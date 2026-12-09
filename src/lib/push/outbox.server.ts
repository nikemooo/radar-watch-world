import type { SupabaseClient } from "@supabase/supabase-js";
import { readApnsConfig, sendApnsNotification, type ApnsConfig, type ApnsEnvironment, type ApnsResult } from "./apns.server";

type Db = SupabaseClient<any, any, any>;

export const MAX_PUSH_ATTEMPTS = 3;
/** A push about an old alert is noise; drop it instead of sending late. */
export const MAX_PUSH_AGE_MS = 24 * 3_600_000;

export type OutboxSummary = {
  configured: boolean;
  considered: number;
  sent: number;
  skipped: number;
  failed: number;
  retrying: number;
};

type Sender = (
  config: ApnsConfig,
  token: string,
  environment: ApnsEnvironment,
  payload: { title: string; body: string; threadId?: string; data?: Record<string, string> },
) => Promise<ApnsResult>;

/**
 * Deliver pending push_outbox rows. Safe to call on every tick: without APNs
 * secrets it does nothing, each row is claimed before sending so concurrent
 * ticks cannot double-send, and every row ends sent, skipped or failed.
 */
export async function processPushOutbox(
  db: Db,
  options: { limit?: number; nowMs?: number; config?: ApnsConfig | null; send?: Sender } = {},
): Promise<OutboxSummary> {
  const summary: OutboxSummary = { configured: false, considered: 0, sent: 0, skipped: 0, failed: 0, retrying: 0 };
  const config = options.config === undefined ? readApnsConfig() : options.config;
  if (!config) return summary;
  summary.configured = true;
  const send: Sender = options.send ?? ((c, t, e, p) => sendApnsNotification(c, t, e, p));
  const nowMs = options.nowMs ?? Date.now();

  const { data: rows, error } = await db
    .from("push_outbox")
    .select("id, alert_id, user_id, attempts, created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(options.limit ?? 25);
  if (error) throw new Error("push outbox read failed");

  for (const row of rows ?? []) {
    summary.considered++;
    const finish = (status: string, extra: Record<string, unknown> = {}) =>
      db.from("push_outbox").update({ status, ...extra }).eq("id", row.id);

    if (nowMs - Date.parse(row.created_at) > MAX_PUSH_AGE_MS) {
      await finish("skipped", { last_error: "stale" });
      summary.skipped++;
      continue;
    }
    // Claim: only one worker moves attempts from n to n+1.
    const { data: claimed } = await db
      .from("push_outbox")
      .update({ attempts: row.attempts + 1 })
      .eq("id", row.id)
      .eq("status", "pending")
      .eq("attempts", row.attempts)
      .select("id");
    if (!claimed || claimed.length === 0) continue;

    const [{ data: alert }, { data: devices }] = await Promise.all([
      db.from("alerts").select("id, title, summary, radar_id").eq("id", row.alert_id).maybeSingle(),
      db
        .from("push_devices")
        .select("id, token, environment")
        .eq("user_id", row.user_id)
        .eq("enabled", true)
        .is("invalidated_at", null),
    ]);
    if (!alert || !devices || devices.length === 0) {
      await finish("skipped", { last_error: !alert ? "alert_missing" : "no_active_device" });
      summary.skipped++;
      continue;
    }

    let delivered = 0;
    let lastReason = "";
    for (const device of devices) {
      const message = {
        title: alert.title,
        body: alert.summary,
        threadId: alert.radar_id ?? undefined,
        data: { alertId: alert.id, ...(alert.radar_id ? { radarId: alert.radar_id } : {}) },
      };
      let environment = device.environment as ApnsEnvironment;
      let result = await send(config, device.token, environment, message);
      // The app cannot tell Xcode builds (sandbox) from TestFlight/App Store
      // (production). A token rejected as bad in one environment is retried in
      // the other, and the device is corrected if that works.
      if (!result.ok && result.permanent && result.reason === "BadDeviceToken") {
        const other: ApnsEnvironment = environment === "production" ? "sandbox" : "production";
        const retry = await send(config, device.token, other, message);
        if (retry.ok) {
          result = retry;
          environment = other;
          await db.from("push_devices").update({ environment }).eq("id", device.id);
        }
      }
      if (result.ok) {
        delivered++;
      } else {
        lastReason = result.reason;
        if (result.permanent) {
          await db
            .from("push_devices")
            .update({ invalidated_at: new Date(nowMs).toISOString(), enabled: false })
            .eq("id", device.id);
        }
      }
    }

    if (delivered > 0) {
      await finish("sent", { sent_at: new Date(nowMs).toISOString(), last_error: null });
      summary.sent++;
    } else if (row.attempts + 1 >= MAX_PUSH_ATTEMPTS) {
      await finish("failed", { last_error: lastReason.slice(0, 100) });
      summary.failed++;
    } else {
      // Stays pending for the next tick; record why.
      await db.from("push_outbox").update({ last_error: lastReason.slice(0, 100) }).eq("id", row.id);
      summary.retrying++;
    }
  }
  return summary;
}
