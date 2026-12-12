import type { SupabaseClient } from "@supabase/supabase-js";
import { ALWAYS_ON_ASSET_IDS, type CatalogAsset } from "./catalog";
import { loadAssetMap } from "./registry.server";
import { detectMoves, TRIGGER_COOLDOWN_MS, type Tick } from "./triggers";

// The generated Database type is extended after the migration is applied.
type Db = SupabaseClient<any, any, any>;

/** An asset is re-priced at most this often. */
export const PRICE_INTERVAL_MS = 4 * 60_000;
const MAX_PER_TICK = 60;
/** User-added symbols are priced less often, which keeps free-feed traffic bounded. */
export const CUSTOM_PRICE_INTERVAL_MS = 10 * 60_000;
const HISTORY_MS = 26 * 3_600_000;
const RETENTION_MS = 8 * 24 * 3_600_000;

export interface AssetTickSummary {
  watched: number;
  priced: number;
  failed: number;
  triggers: number;
}

type Quote = (symbol: string) => Promise<{ value: number; currency: string | null; observedAt: string } | null>;

/**
 * One cheap pass, safe to run every minute: price every asset somebody watches
 * (free feeds, no AI), store the tick, and record a trigger when the move is
 * unusual. Analysis is a later, separate step that only runs on triggers.
 */
export async function runAssetWatcher(
  db: Db,
  options: { now?: number; quote?: Quote; catalog?: readonly CatalogAsset[] } = {},
): Promise<AssetTickSummary> {
  const now = options.now ?? Date.now();
  const summary: AssetTickSummary = { watched: 0, priced: 0, failed: 0, triggers: 0 };
  const quote: Quote =
    options.quote ?? (async (s) => (await (await import("../market/yahoo.server")).yahooQuote(s)) as never);

  const { data: watches, error } = await db.from("asset_watches").select("asset_id").limit(5000);
  if (error) throw new Error("asset watches read failed");
  const watched = new Set<string>([...ALWAYS_ON_ASSET_IDS, ...(watches ?? []).map((w: { asset_id: string }) => w.asset_id)]);
  const known = options.catalog ? [...options.catalog] : [...(await loadAssetMap(db)).values()];
  const due = known.filter((a) => watched.has(a.id));
  summary.watched = due.length;

  const sinceIso = new Date(now - HISTORY_MS).toISOString();
  let handled = 0;
  for (const asset of due) {
    if (handled >= MAX_PER_TICK) break;
    const { data: rows, error: tickErr } = await db
      .from("asset_ticks")
      .select("price, fetched_at")
      .eq("asset_id", asset.id)
      .gte("fetched_at", sinceIso)
      .order("fetched_at", { ascending: true })
      .limit(2000);
    if (tickErr) {
      summary.failed++;
      continue;
    }
    const history: Tick[] = (rows ?? []).map((r: { price: number; fetched_at: string }) => ({
      price: r.price,
      at: Date.parse(r.fetched_at),
    }));
    const last = history.at(-1);
    if (last && now - last.at < (asset.id.startsWith("y:") ? CUSTOM_PRICE_INTERVAL_MS : PRICE_INTERVAL_MS)) continue;
    handled++;

    try {
      const q = await quote(asset.yahoo);
      if (!q || !(q.value > 0)) {
        summary.failed++;
        continue;
      }
      await db.from("asset_ticks").insert({
        asset_id: asset.id,
        price: q.value,
        currency: q.currency,
        observed_at: q.observedAt,
        fetched_at: new Date(now).toISOString(),
      });
      summary.priced++;
      const moves = detectMoves(asset.kind, [...history, { price: q.value, at: now }], now);
      for (const move of moves) {
        const { data: recent } = await db
          .from("asset_triggers")
          .select("id")
          .eq("asset_id", asset.id)
          .eq("window_kind", move.window)
          .eq("direction", move.direction)
          .gte("detected_at", new Date(now - TRIGGER_COOLDOWN_MS).toISOString())
          .limit(1);
        if (recent && recent.length > 0) continue;
        const { error: insErr } = await db.from("asset_triggers").insert({
          asset_id: asset.id,
          window_kind: move.window,
          direction: move.direction,
          change_pct: move.changePct,
          price_from: move.priceFrom,
          price_to: move.priceTo,
          detected_at: new Date(now).toISOString(),
        });
        if (!insErr) summary.triggers++;
      }
    } catch {
      summary.failed++;
    }
  }

  // Housekeeping: forget user-added symbols nobody has watched for a week.
  const { data: oldCustom } = await db
    .from("custom_assets")
    .select("id")
    .lt("created_at", new Date(now - 7 * 24 * 3_600_000).toISOString())
    .limit(500);
  const orphans = (oldCustom ?? []).map((r: { id: string }) => r.id).filter((id: string) => !watched.has(id));
  if (orphans.length > 0) await db.from("custom_assets").delete().in("id", orphans);

  // Housekeeping: keep a week of ticks, no more.
  await db.from("asset_ticks").delete().lt("fetched_at", new Date(now - RETENTION_MS).toISOString());
  return summary;
}
