import { MOVE_THRESHOLD_PCT, SHORT_WINDOW_MINUTES, type AssetKind } from "./catalog";

export interface Tick {
  price: number;
  at: number; // epoch ms
}

export interface DetectedMove {
  window: "short" | "day";
  direction: "up" | "down";
  changePct: number;
  priceFrom: number;
  priceTo: number;
}

/** Same asset, same direction, same window: stay quiet this long after a trigger. */
export const TRIGGER_COOLDOWN_MS = 60 * 60_000;
const DAY_MS = 24 * 3_600_000;

/** Reference price = the oldest tick that is still inside the window (>= window/2 old). */
function reference(ticks: Tick[], now: number, windowMs: number): Tick | null {
  let best: Tick | null = null;
  for (const t of ticks) {
    const age = now - t.at;
    if (age > windowMs || age < windowMs * 0.5) continue;
    if (!best || t.at < best.at) best = t;
  }
  return best;
}

/**
 * Pure, free, no AI: did the latest price move unusually far against recent ticks?
 * `ticks` must include the latest one (oldest first or any order).
 */
export function detectMoves(kind: AssetKind, ticks: Tick[], now: number): DetectedMove[] {
  if (ticks.length < 2) return [];
  const latest = ticks.reduce((a, b) => (b.at > a.at ? b : a));
  const limits = MOVE_THRESHOLD_PCT[kind];
  const out: DetectedMove[] = [];
  const windows: { window: "short" | "day"; ms: number; pct: number }[] = [
    { window: "short", ms: SHORT_WINDOW_MINUTES * 60_000, pct: limits.short },
    { window: "day", ms: DAY_MS, pct: limits.day },
  ];
  for (const w of windows) {
    const ref = reference(ticks.filter((t) => t !== latest), now, w.ms);
    if (!ref || ref.price <= 0) continue;
    const changePct = ((latest.price - ref.price) / ref.price) * 100;
    if (Math.abs(changePct) >= w.pct) {
      out.push({
        window: w.window,
        direction: changePct > 0 ? "up" : "down",
        changePct: Math.round(changePct * 100) / 100,
        priceFrom: ref.price,
        priceTo: latest.price,
      });
    }
  }
  return out;
}
