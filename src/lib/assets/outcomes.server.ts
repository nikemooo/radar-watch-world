import { pickTick } from "./outcomes";

const HOUR = 3_600_000;
const TOLERANCE = 30 * 60_000;

/**
 * Fill in the track record: for every flagged move from the last 26 hours,
 * store the price at detection and, once enough time has passed, the price
 * 1, 4 and 24 hours later (taken from our own stored ticks).
 */
export async function recordOutcomes(db: any, now = Date.now()): Promise<{ updated: number }> {
  const since = new Date(now - 26 * HOUR).toISOString();
  const { data: triggers } = await db
    .from("asset_triggers")
    .select("id, asset_id, direction, price_to, detected_at")
    .gte("detected_at", since)
    .limit(200);
  let updated = 0;
  for (const t of (triggers ?? []) as { id: string; asset_id: string; direction: "up" | "down"; price_to: number; detected_at: string }[]) {
    const detected = Date.parse(t.detected_at);
    const { data: existing } = await db.from("asset_outcomes").select("price_1h, price_4h, price_24h").eq("trigger_id", t.id).maybeSingle();
    const need = {
      price_1h: existing?.price_1h == null && now >= detected + HOUR,
      price_4h: existing?.price_4h == null && now >= detected + 4 * HOUR,
      price_24h: existing?.price_24h == null && now >= detected + 24 * HOUR,
    };
    if (existing && !need.price_1h && !need.price_4h && !need.price_24h) continue;
    const { data: ticks } = await db
      .from("asset_ticks")
      .select("price, fetched_at")
      .eq("asset_id", t.asset_id)
      .gte("fetched_at", new Date(detected).toISOString())
      .lte("fetched_at", new Date(detected + 24 * HOUR + TOLERANCE).toISOString())
      .order("fetched_at", { ascending: true })
      .limit(1000);
    const list = (ticks ?? []) as { price: number; fetched_at: string }[];
    const row: Record<string, unknown> = {
      trigger_id: t.id,
      asset_id: t.asset_id,
      direction: t.direction,
      price_at: t.price_to,
      detected_at: t.detected_at,
      price_1h: existing?.price_1h ?? (need.price_1h ? pickTick(list, detected + HOUR, TOLERANCE) : null),
      price_4h: existing?.price_4h ?? (need.price_4h ? pickTick(list, detected + 4 * HOUR, TOLERANCE) : null),
      price_24h: existing?.price_24h ?? (need.price_24h ? pickTick(list, detected + 24 * HOUR, TOLERANCE) : null),
      updated_at: new Date(now).toISOString(),
    };
    const { error } = await db.from("asset_outcomes").upsert(row, { onConflict: "trigger_id" });
    if (!error) updated++;
  }
  return { updated };
}
