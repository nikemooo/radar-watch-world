import { describe, expect, it } from "vitest";
import { generateKeyPairSync, verify } from "node:crypto";
import {
  buildApnsBody,
  buildApnsJwt,
  readApnsConfig,
  sendApnsNotification,
} from "../push/apns.server";
import { processPushOutbox } from "../push/outbox.server";

// Throwaway key generated per run; never a real credential.
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const keyPem = privateKey.export({ type: "pkcs8", format: "pem" }) as string;
const config = { keyPem, keyId: "KEYID12345", teamId: "TEAM123456", bundleId: "app.lovable.radar" };
const respond = (status: number, body?: object) =>
  (async () => new Response(body ? JSON.stringify(body) : null, { status })) as unknown as typeof fetch;
const message = { title: "T", body: "B" };

describe("APNs client", () => {
  it("signs a valid ES256 provider token", async () => {
    const [h, c, sig] = (await buildApnsJwt(config, 1_800_000_000)).split(".");
    expect(JSON.parse(Buffer.from(h!, "base64url").toString())).toEqual({ alg: "ES256", kid: "KEYID12345" });
    expect(JSON.parse(Buffer.from(c!, "base64url").toString())).toEqual({ iss: "TEAM123456", iat: 1_800_000_000 });
    expect(
      verify("sha256", Buffer.from(`${h}.${c}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(sig!, "base64url")),
    ).toBe(true);
  });
  it("stays idle without all four secrets and accepts literal \\n in the key", () => {
    expect(readApnsConfig({})).toBeNull();
    const env = { APNS_KEY_P8: keyPem.replace(/\n/g, "\\n"), APNS_KEY_ID: "a", APNS_TEAM_ID: "b", APNS_BUNDLE_ID: "c" };
    expect(readApnsConfig(env)?.keyPem).toContain("\n");
  });
  it("targets the right host and topic per environment", async () => {
    const seen: { url: string; topic: string }[] = [];
    const spy = (async (url: string, init: RequestInit) => {
      seen.push({ url, topic: (init.headers as Record<string, string>)["apns-topic"]! });
      return new Response(null, { status: 200 });
    }) as unknown as typeof fetch;
    await sendApnsNotification(config, "tok", "sandbox", message, spy, 1_800_000_000);
    await sendApnsNotification(config, "tok", "production", message, spy, 1_800_000_000);
    expect(seen[0]!.url.startsWith("https://api.sandbox.push.apple.com/3/device/tok")).toBe(true);
    expect(seen[1]!.url.startsWith("https://api.push.apple.com/3/device/tok")).toBe(true);
    expect(seen[0]!.topic).toBe("app.lovable.radar");
  });
  it("classifies failures: dead tokens permanent, auth and rate limits retryable", async () => {
    const send = (status: number, reason: string) =>
      sendApnsNotification(config, "t", "sandbox", message, respond(status, { reason }), 1_800_000_000);
    expect(await send(400, "BadDeviceToken")).toMatchObject({ ok: false, permanent: true });
    expect(await send(410, "Unregistered")).toMatchObject({ ok: false, permanent: true });
    expect(await send(403, "InvalidProviderToken")).toMatchObject({ ok: false, permanent: false });
    expect(await send(429, "TooManyRequests")).toMatchObject({ ok: false, permanent: false });
  });
  it("truncates long text to Apple-friendly sizes", () => {
    const parsed = JSON.parse(buildApnsBody({ title: "x".repeat(500), body: "y".repeat(500) }));
    expect(parsed.aps.alert.body).toHaveLength(178);
    expect(parsed.aps.alert.title).toHaveLength(120);
  });
});

type Row = Record<string, unknown>;
function fakeDb(tables: Record<string, Row[]>) {
  const from = (name: string) => {
    const filters: [string, unknown][] = [];
    let update: Row | null = null;
    let max = Infinity;
    const match = () => tables[name]!.filter((r) => filters.every(([k, v]) => r[k] === v || (v === null && r[k] == null)));
    const api: Record<string, unknown> = {
      select: () => api,
      order: () => api,
      limit: (n: number) => ((max = n), api),
      eq: (k: string, v: unknown) => (filters.push([k, v]), api),
      is: (k: string, v: unknown) => (filters.push([k, v]), api),
      update: (v: Row) => ((update = v), api),
      maybeSingle: async () => ({ data: match()[0] ?? null }),
      then: (resolve: (v: unknown) => void) => {
        const rows = match().slice(0, max);
        if (update) rows.forEach((r) => Object.assign(r, update));
        resolve({ data: rows, error: null });
      },
    };
    return api;
  };
  return { from } as never;
}

describe("push outbox", () => {
  const now = Date.parse("2026-12-09T22:00:00Z");
  const pending = (id: string, user: string, createdAt: string, attempts = 0): Row => ({
    id, alert_id: "a1", user_id: user, attempts, status: "pending", created_at: createdAt,
  });
  it("sends, skips and fails correctly, and invalidates dead tokens", async () => {
    const tables = {
      push_outbox: [
        pending("o1", "u1", "2026-12-09T21:50:00Z"),
        pending("o2", "u2", "2026-12-09T21:50:00Z"),
        pending("o3", "u1", "2026-12-07T21:50:00Z"),
        pending("o4", "u3", "2026-12-09T21:50:00Z", 2),
      ],
      alerts: [{ id: "a1", title: "Gold up", summary: "Gold crossed 4000", radar_id: "r1" }],
      push_devices: [
        { id: "d1", user_id: "u1", token: "T1", environment: "sandbox", enabled: true, invalidated_at: null },
        { id: "d3", user_id: "u3", token: "T3", environment: "production", enabled: true, invalidated_at: null },
      ],
    };
    const summary = await processPushOutbox(fakeDb(tables), {
      nowMs: now,
      config,
      send: async (_c, token) => (token === "T3" ? { ok: false, permanent: true, reason: "BadDeviceToken" } : { ok: true }),
    });
    expect(summary).toMatchObject({ sent: 1, skipped: 2, failed: 1, retrying: 0 });
    expect(Object.fromEntries(tables.push_outbox.map((r) => [r["id"], r["status"]]))).toEqual({
      o1: "sent", o2: "skipped", o3: "skipped", o4: "failed",
    });
    expect(tables.push_devices.find((d) => d["id"] === "d3")?.["enabled"]).toBe(false);
  });
  it("retries a rejected token in the other environment and corrects the device", async () => {
    const tables = {
      push_outbox: [pending("o1", "u1", "2026-12-09T21:50:00Z")],
      alerts: [{ id: "a1", title: "Gold up", summary: "Gold crossed 4000", radar_id: "r1" }],
      push_devices: [
        { id: "d1", user_id: "u1", token: "T1", environment: "production", enabled: true, invalidated_at: null },
      ],
    };
    const calls: string[] = [];
    const summary = await processPushOutbox(fakeDb(tables), {
      nowMs: now,
      config,
      send: async (_c, _t, environment) => {
        calls.push(environment);
        return environment === "production" ? { ok: false, permanent: true, reason: "BadDeviceToken" } : { ok: true };
      },
    });
    expect(calls).toEqual(["production", "sandbox"]);
    expect(summary).toMatchObject({ sent: 1, failed: 0 });
    expect(tables.push_devices[0]!["environment"]).toBe("sandbox");
    expect(tables.push_devices[0]!["enabled"]).toBe(true);
  });
  it("does nothing when APNs is not configured", async () => {
    const tables = { push_outbox: [pending("o1", "u1", "2026-12-09T21:50:00Z")], alerts: [], push_devices: [] };
    expect(await processPushOutbox(fakeDb(tables), { config: null })).toMatchObject({ configured: false, considered: 0 });
    expect(tables.push_outbox[0]!["status"]).toBe("pending");
  });
});
