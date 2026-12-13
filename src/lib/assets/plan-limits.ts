/** What each plan gets from the shared asset layer. Pure, client-safe. */
const WATCH_LIMIT: Record<string, number> = { free: 2, lite: 5, plus: 10, pro: 30, pro_plus: 30 };

/** Minutes an alert waits before it reaches each plan. Pro gets it first. */
const DELAY_MINUTES: Record<string, number> = { free: 20, lite: 5, plus: 5, pro: 0, pro_plus: 0 };

/** Own RSS sources (paid plans only). */
const FEED_LIMIT: Record<string, number> = { free: 0, lite: 3, plus: 3, pro: 10, pro_plus: 10 };

/** How many days of the track record each plan can look back. */
const HISTORY_DAYS: Record<string, number> = { free: 7, lite: 30, plus: 30, pro: 180, pro_plus: 180 };

/** Kept for code that wants the free-plan delay as a number. */
export const FREE_DELAY_MS = DELAY_MINUTES["free"]! * 60_000;

export function watchLimit(planKey: string): number {
  return WATCH_LIMIT[planKey] ?? WATCH_LIMIT["free"]!;
}

export function deliveryDelayMs(planKey: string): number {
  return (DELAY_MINUTES[planKey] ?? DELAY_MINUTES["free"]!) * 60_000;
}

export function customFeedLimit(planKey: string): number {
  return FEED_LIMIT[planKey] ?? 0;
}

export function trackHistoryDays(planKey: string): number {
  return HISTORY_DAYS[planKey] ?? HISTORY_DAYS["free"]!;
}

export function isProPlan(planKey: string): boolean {
  return planKey === "pro" || planKey === "pro_plus";
}
