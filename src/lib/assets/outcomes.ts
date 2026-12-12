/** Pure helpers for the track record. Client-safe. */

export type OutcomeRow = {
  direction: "up" | "down";
  price_at: number;
  price_1h: number | null;
  price_4h: number | null;
  price_24h: number | null;
};

export type Horizon = "1h" | "4h" | "24h";

/** Percent move since detection, signed so that positive = the flagged direction continued. */
export function followThroughPct(direction: "up" | "down", priceAt: number, later: number | null): number | null {
  if (later == null || !(priceAt > 0)) return null;
  const raw = ((later - priceAt) / priceAt) * 100;
  return direction === "up" ? raw : -raw;
}

export function summarise(rows: OutcomeRow[], horizon: Horizon): { measured: number; continued: number; rate: number | null } {
  const key = horizon === "1h" ? "price_1h" : horizon === "4h" ? "price_4h" : "price_24h";
  let measured = 0;
  let continued = 0;
  for (const r of rows) {
    const pct = followThroughPct(r.direction, r.price_at, r[key]);
    if (pct == null) continue;
    measured++;
    if (pct > 0) continued++;
  }
  return { measured, continued, rate: measured ? continued / measured : null };
}

/** First tick at or after the target time, but no more than `toleranceMs` later. */
export function pickTick(
  ticks: { price: number; fetched_at: string }[],
  targetMs: number,
  toleranceMs: number,
): number | null {
  let best: { price: number; t: number } | null = null;
  for (const k of ticks) {
    const t = Date.parse(k.fetched_at);
    if (t >= targetMs && t <= targetMs + toleranceMs && (!best || t < best.t)) best = { price: k.price, t };
  }
  return best ? best.price : null;
}
