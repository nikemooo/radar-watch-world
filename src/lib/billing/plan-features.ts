/**
 * Plan feature bullets are derived from the plan's own numbers instead of the
 * English strings stored in the database, so every language shows the same
 * facts in its own words.
 */
import type { TranslationKey, TranslateVars } from "@/lib/i18n";
import { customFeedLimit, deliveryDelayMs, isProPlan, trackHistoryDays, watchLimit } from "@/lib/assets/plan-limits";

export type Translate = (key: TranslationKey, vars?: TranslateVars) => string;

export type PlanShape = {
  key: string;
  max_radars: number;
  min_check_interval_minutes: number;
  max_alerts_per_month: number | null;
  history_days: number;
  detail_fetch_level: string;
  priority_processing?: boolean;
};

/** "every hour" / "once a day" / "every 6 hours" / "every 45 minutes". */
export function formatSweepInterval(minutes: number, t: Translate): string {
  if (minutes === 60) return t("interval.hourly");
  if (minutes === 1440) return t("interval.daily");
  if (minutes % 60 === 0) return t("interval.everyHours", { hours: minutes / 60 });
  return t("interval.everyMinutes", { minutes });
}

export function formatHistory(days: number, t: Translate): string {
  return days >= 365 ? t("plan.feature.historyYear") : t("plan.feature.history", { days });
}

/** The localized bullet list shown on the pricing and billing cards. */
export function planFeatures(plan: PlanShape, t: Translate): string[] {
  const key = plan.key;
  const delay = Math.round(deliveryDelayMs(key) / 60_000);
  const bullets: string[] = [t("plan.a.watch", { count: watchLimit(key) })];
  if (key === "free") bullets.push(t("plan.a.speed.free", { minutes: delay }));
  else if (delay > 0) bullets.push(t("plan.a.speed.plus", { minutes: delay }));
  else bullets.push(t("plan.a.speed.pro"));
  bullets.push(t("plan.a.pulse"));
  if (key !== "free") {
    bullets.push(t("plan.a.sensitivity"));
    bullets.push(t("plan.a.sources", { count: customFeedLimit(key) }));
  }
  bullets.push(t("plan.a.track", { days: trackHistoryDays(key) }));
  bullets.push(isProPlan(key) ? t("plan.a.weeklyPro") : t("plan.a.weeklyBasic"));
  if (isProPlan(key)) bullets.push(t("plan.a.priority"));
  return bullets;
}
