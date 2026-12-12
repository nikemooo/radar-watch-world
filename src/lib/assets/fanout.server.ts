import type { SupabaseClient } from "@supabase/supabase-js";
import { loadAssetMap } from "./registry.server";
import { deliveryDelayMs } from "./plan-limits";
import { asSensitivity, passesSensitivity, type Sensitivity } from "./sensitivity";

type Db = SupabaseClient<any, any, any>;

const LOOKBACK_MS = 6 * 3_600_000;
const MAX_ALERTS_PER_TICK = 200;

export function importanceFor(strength: number): "critical" | "important" | "interesting" | "minor" {
  if (strength >= 5) return "critical";
  if (strength >= 4) return "important";
  if (strength >= 2) return "interesting";
  return "minor";
}

interface AnalysisRow {
  id: string;
  asset_id: string;
  trigger_id: string;
  strength: number;
  direction: string;
  headline_en: string;
  headline_sv: string;
  summary_en: string;
  summary_sv: string;
  sources: unknown;
  created_at: string;
}

/**
 * Turn shared analyses into one alert per watching user. Free plans wait for
 * their delay; every delivery records how long it took from the first detected
 * price move, so latency can be measured instead of guessed.
 */
export async function deliverAnalyses(
  db: Db,
  options: { now?: number } = {},
): Promise<{ delivered: number; waiting: number }> {
  const now = options.now ?? Date.now();
  const out = { delivered: 0, waiting: 0 };
  const { data: analyses } = await db
    .from("asset_analyses")
    .select("*")
    .gte("created_at", new Date(now - LOOKBACK_MS).toISOString())
    .order("created_at", { ascending: true })
    .limit(50);

  const assetMap = await loadAssetMap(db);
  const planCache = new Map<string, string>();
  const sensCache = new Map<string, Sensitivity>();
  const { getEntitlements } = await import("../billing/entitlements.server");

  for (const a of (analyses ?? []) as AnalysisRow[]) {
    if (out.delivered >= MAX_ALERTS_PER_TICK) break;
    const asset = assetMap.get(a.asset_id);
    if (!asset) continue;
    const [{ data: watchers }, { data: done }, { data: trig }] = await Promise.all([
      db.from("asset_watches").select("user_id").eq("asset_id", a.asset_id),
      db.from("asset_deliveries").select("user_id").eq("analysis_id", a.id),
      db.from("asset_triggers").select("detected_at, change_pct, price_from, price_to").eq("id", a.trigger_id).maybeSingle(),
    ]);
    if (!trig) continue;
    const delivered = new Set((done ?? []).map((d: { user_id: string }) => d.user_id));
    const detectedMs = Date.parse(trig.detected_at);

    for (const w of (watchers ?? []) as { user_id: string }[]) {
      if (delivered.has(w.user_id)) continue;
      let plan = planCache.get(w.user_id);
      if (!plan) {
        plan = (await getEntitlements(db, w.user_id)).planKey;
        planCache.set(w.user_id, plan);
      }
      if (now < Date.parse(a.created_at) + deliveryDelayMs(plan)) {
        out.waiting++;
        continue;
      }
      let sens = sensCache.get(w.user_id);
      if (!sens) {
        const { data: setting } = await db.from("asset_settings").select("sensitivity").eq("user_id", w.user_id).maybeSingle();
        sens = asSensitivity(setting?.sensitivity);
        sensCache.set(w.user_id, sens);
      }
      if (!passesSensitivity(a.strength, sens)) {
        // Below this person's threshold: record it so it is never reconsidered, but send nothing.
        await db.from("asset_deliveries").insert({
          user_id: w.user_id,
          analysis_id: a.id,
          trigger_detected_at: trig.detected_at,
          latency_seconds: 0,
          delivered_at: new Date(now).toISOString(),
        });
        continue;
      }
      const { data: profile } = await db.from("profiles").select("market_code").eq("id", w.user_id).maybeSingle();
      const sv = (profile?.market_code ?? "").toUpperCase() === "SE";
      const sources = (a.sources as { title: string; url: string }[] | null) ?? [];
      const pct = `${trig.change_pct > 0 ? "+" : ""}${trig.change_pct}%`;

      // Claim the delivery first so two ticks can never alert the same person twice.
      const latency = Math.max(0, Math.round((now - detectedMs) / 1000));
      const { error: claimErr } = await db.from("asset_deliveries").insert({
        user_id: w.user_id,
        analysis_id: a.id,
        trigger_detected_at: trig.detected_at,
        latency_seconds: latency,
        delivered_at: new Date(now).toISOString(),
      });
      if (claimErr) continue;

      const { data: alert, error: alertErr } = await db
        .from("alerts")
        .insert({
          user_id: w.user_id,
          radar_id: null,
          title: `${asset.symbol} ${pct} — ${sv ? a.headline_sv : a.headline_en}`.slice(0, 160),
          summary: `${sv ? a.summary_sv : a.summary_en}${
            deliveryDelayMs(plan) > 0
              ? sv
                ? `\n\nLevererad ${Math.round(deliveryDelayMs(plan) / 60_000)} min efter betalande användare.`
                : `\n\nDelivered ${Math.round(deliveryDelayMs(plan) / 60_000)} min after paying users.`
              : ""
          }`,
          what_changed: `${asset.name[sv ? "sv" : "en"]} ${pct} (${trig.price_from} → ${trig.price_to})`,
          why_it_matters: null,
          importance: importanceFor(a.strength),
          confidence: Math.min(1, 0.4 + a.strength * 0.1),
          sources,
          event_type: "asset_move",
          status: "new",
          baseline: { asset_id: a.asset_id, analysis_id: a.id, strength: a.strength, direction: a.direction },
        } as never)
        .select("id")
        .single();
      if (alertErr || !alert) {
        await db.from("asset_deliveries").delete().eq("user_id", w.user_id).eq("analysis_id", a.id);
        continue;
      }
      await db.from("asset_deliveries").update({ alert_id: alert.id }).eq("user_id", w.user_id).eq("analysis_id", a.id);
      out.delivered++;
    }
  }
  return out;
}
