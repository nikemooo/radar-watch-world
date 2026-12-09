/**
 * Minimal APNs (Apple Push Notification service) client using token auth.
 * Web-standard APIs only (crypto.subtle, fetch), no external dependencies.
 * Credentials come from environment secrets and are never logged.
 */

export type ApnsConfig = { keyPem: string; keyId: string; teamId: string; bundleId: string };
export type ApnsEnvironment = "sandbox" | "production";

/** Read the four secrets; null when any is missing so callers can stay idle. */
export function readApnsConfig(env: Record<string, string | undefined> = process.env): ApnsConfig | null {
  const keyPem = env["APNS_KEY_P8"]?.replace(/\\n/g, "\n").trim();
  const keyId = env["APNS_KEY_ID"]?.trim();
  const teamId = env["APNS_TEAM_ID"]?.trim();
  const bundleId = env["APNS_BUNDLE_ID"]?.trim();
  if (!keyPem || !keyId || !teamId || !bundleId) return null;
  return { keyPem, keyId, teamId, bundleId };
}

const b64url = (input: ArrayBuffer | string): string => {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : new Uint8Array(input);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

function pemToDer(pem: string): ArrayBuffer {
  const body = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  const raw = atob(body);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out.buffer;
}

/** ES256 provider token. Apple requires refreshing it between 20 and 60 minutes. */
export async function buildApnsJwt(config: ApnsConfig, nowSeconds: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToDer(config.keyPem),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const signingInput = `${b64url(JSON.stringify({ alg: "ES256", kid: config.keyId }))}.${b64url(
    JSON.stringify({ iss: config.teamId, iat: nowSeconds }),
  )}`;
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${b64url(signature)}`;
}

let cached: { jwt: string; issuedAt: number; keyId: string } | null = null;
const JWT_TTL_SECONDS = 40 * 60;

async function providerToken(config: ApnsConfig, nowSeconds: number): Promise<string> {
  if (cached && cached.keyId === config.keyId && nowSeconds - cached.issuedAt < JWT_TTL_SECONDS) {
    return cached.jwt;
  }
  const jwt = await buildApnsJwt(config, nowSeconds);
  cached = { jwt, issuedAt: nowSeconds, keyId: config.keyId };
  return jwt;
}

export type ApnsPayload = { title: string; body: string; threadId?: string; data?: Record<string, string> };

export function buildApnsBody(payload: ApnsPayload): string {
  return JSON.stringify({
    aps: {
      alert: { title: payload.title.slice(0, 120), body: payload.body.slice(0, 178) },
      sound: "default",
      ...(payload.threadId ? { "thread-id": payload.threadId } : {}),
    },
    ...(payload.data ?? {}),
  });
}

export type ApnsResult =
  | { ok: true }
  | { ok: false; permanent: boolean; reason: string };

/** Reasons Apple gives when the token itself is dead and must not be retried. */
const DEAD_TOKEN_REASONS = new Set(["BadDeviceToken", "Unregistered", "DeviceTokenNotForTopic"]);

export function classifyApnsFailure(status: number, reason: string): { permanent: boolean; reason: string } {
  if (status === 410 || DEAD_TOKEN_REASONS.has(reason)) return { permanent: true, reason: reason || "Unregistered" };
  return { permanent: false, reason: reason || `http_${status}` };
}

export async function sendApnsNotification(
  config: ApnsConfig,
  deviceToken: string,
  environment: ApnsEnvironment,
  payload: ApnsPayload,
  fetchImpl: typeof fetch = fetch,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<ApnsResult> {
  const host = environment === "production" ? "api.push.apple.com" : "api.sandbox.push.apple.com";
  let response: Response;
  try {
    response = await fetchImpl(`https://${host}/3/device/${encodeURIComponent(deviceToken)}`, {
      method: "POST",
      headers: {
        authorization: `bearer ${await providerToken(config, nowSeconds)}`,
        "apns-topic": config.bundleId,
        "apns-push-type": "alert",
        "apns-priority": "10",
        "content-type": "application/json",
      },
      body: buildApnsBody(payload),
    });
  } catch {
    return { ok: false, permanent: false, reason: "network_error" };
  }
  if (response.ok) return { ok: true };
  let reason = "";
  try {
    reason = String(((await response.json()) as { reason?: string }).reason ?? "");
  } catch {
    /* Apple sends an empty body for some failures. */
  }
  // 403 means our credentials are wrong; never treat it as a dead device token.
  if (response.status === 403) return { ok: false, permanent: false, reason: reason || "auth_failed" };
  return { ok: false, ...classifyApnsFailure(response.status, reason) };
}
