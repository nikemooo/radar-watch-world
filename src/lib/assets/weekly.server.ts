import type { SupabaseClient } from "@supabase/supabase-js";
import { loadAssetMap } from "./registry.server";

type Db = SupabaseClient<any, any, any>;

/** Local weekday (0 = Sunday) and hour for an IANA timezone. */
export function localTime(now: number, timezone: string): { weekday: number; hour: number } {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(new Date(now));
    const wd = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
    const hr = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    return { weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(wd), hour: hr };
  } catch {
    return { weekday: -1, hour: -1 };
  }
}

/**
 * Sunday summary: one alert per user with the week's price change for every
 * asset they watch plus how many unusual moves were detected. No AI involved.
 * Sent once per week, around the user's digest hour (default 18).
 */
export async function sendWeeklySummaries(db: Db, options: { now?: number } = {}): Promise<{ sent: number }> {
  const now = options.now ?? Date.now();
  const out = { sent: 0 };
  const { data: watchers } = await db.from("asset_watches").select("user_id, asset_id").limit(20000);
  const byUser = new Map<string, string[]>();
  for (const w of (watchers ?? []) as { user_id: string; asset_id: string }[]) {
    byUser.set(w.user_id, [...(byUser.get(w.user_id) ?? []), w.asset_id]);
  }
  if (byUser.size === 0) return out;

  const assetMap = await loadAssetMap(db);
  const weekAgo = new Date(now - 7 * 24 * 3_600_000).toISOString();
  for (const [userId, assetIds] of byUser) {
    const { data: profile } = await db.from("profiles").select("timezone, digest_hour, market_code").eq("id", userId).maybeSingle();
    const tz = profile?.timezone || "Europe/Stockholm";
    const local = localTime(now, tz);
    if (local.weekday !== 0 || local.hour !== (profile?.digest_hour ?? 18)) continue;
    const { count: already } = await db
      .from("alerts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("event_type", "asset_weekly")
      .gte("created_at", new Date(now - 6 * 24 * 3_600_000).toISOString());
    if (already) continue;

    const sv = (profile?.market_code ?? "").toUpperCase() === "SE";
    const lines: string[] = [];
    for (const id of assetIds) {
      const asset = assetMap.get(id);
      if (!asset) continue;
      const [{ data: first }, { data: last }, { count: moves }] = await Promise.all([
        db.from("asset_ticks").select("price").eq("asset_id", id).gte("fetched_at", weekAgo).order("fetched_at", { ascending: true }).limit(1),
        db.from("asset_ticks").select("price").eq("asset_id", id).order("fetched_at", { ascending: false }).limit(1),
        db.from("asset_triggers").select("id", { count: "exact", head: true }).eq("asset_id", id).gte("detected_at", weekAgo),
      ]);
      const a = first?.[0]?.price as number | undefined;
      const b = last?.[0]?.price as number | undefined;
      if (!a || !b) continue;
      const pct = ((b - a) / a) * 100;
      const sign = pct > 0 ? "+" : "";
      lines.push(`${asset.name[sv ? "sv" : "en"]}: ${sign}${pct.toFixed(1)}% (${moves ?? 0} ${sv ? "ovanliga rörelser" : "unusual moves"})`);
    }
    if (lines.length === 0) continue;
    const { getEntitlements } = await import("../billing/entitlements.server");
    const { deliveryDelayMs, isProPlan } = await import("./plan-limits");
    const planKey = (await getEntitlements(db, userId)).planKey;
    const delay = Math.round(deliveryDelayMs(planKey) / 60_000);
    if (isProPlan(planKey)) {
      // Pro gets a fuller report: what the flagged moves did afterwards.
      const { summarise } = await import("./outcomes");
      const { data: outcomes } = await db
        .from("asset_outcomes")
        .select("direction, price_at, price_1h, price_4h, price_24h")
        .in("asset_id", assetIds)
        .gte("detected_at", weekAgo)
        .limit(1000);
      const rows = (outcomes ?? []) as import("./outcomes").OutcomeRow[];
      if (rows.length > 0) {
        lines.push(sv ? `Flaggade rörelser i veckan: ${rows.length}.` : `Flagged moves this week: ${rows.length}.`);
        for (const h of ["1h", "4h", "24h"] as const) {
          const r = summarise(rows, h);
          if (r.measured >= 1) {
            lines.push(
              sv
                ? `${h} senare fortsatte ${r.continued} av ${r.measured} rörelser åt samma håll.`
                : `${h} later, ${r.continued} of ${r.measured} moves continued in the same direction.`,
            );
          }
        }
      }
    } else if (delay > 0) {
      lines.push(
        sv
          ? `Pro-användare fick varje notis ${delay} minuter före dig.`
          : `Pro users received every alert ${delay} minutes before you.`,
      );
    }
    const { error } = await db.from("alerts").insert({
      user_id: userId,
      radar_id: null,
      title: sv ? "Veckans sammanfattning" : "Your week in the markets",
      summary: lines.join("\n"),
      importance: "interesting",
      confidence: 1,
      sources: [],
      event_type: "asset_weekly",
      status: "new",
      baseline: { assets: assetIds },
    } as never);
    if (!error) out.sent++;
  }
  return out;
}
