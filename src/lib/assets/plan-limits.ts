/** What each plan gets from the shared asset layer. Pure, client-safe. */
const WATCH_LIMIT: Record<string, number> = { free: 2, lite: 5, plus: 10, pro: 20, pro_plus: 30 };

/** Free users get alerts a little later; paying users get them immediately. */
export const FREE_DELAY_MS = 20 * 60_000;

export function watchLimit(planKey: string): number {
  return WATCH_LIMIT[planKey] ?? WATCH_LIMIT["free"]!;
}

export function deliveryDelayMs(planKey: string): number {
  return planKey === "free" ? FREE_DELAY_MS : 0;
}
