import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlanRow } from "./plans";

type Db = SupabaseClient<any, any, any>;

export type Entitlements = {
  planKey: string;
  plan: PlanRow;
  isInternal: boolean;
  radarCount: number;
  alertsThisMonth: number;
  subscription: {
    status: string;
    cancel_at_period_end: boolean;
    current_period_end: string | null;
    pending_plan_key: string | null;
    pending_effective_at: string | null;
    billing_interval: string;
    stripe_subscription_id: string | null;
    stripe_customer_id: string | null;
  } | null;
};

const ACTIVE = new Set(["active", "trialing", "past_due"]);

export function resolveEffectivePlanKey(
  profile: { plan_key: string | null; is_internal: boolean | null } | null,
  sub: { plan_key: string; status: string; current_period_end: string | null } | null,
  now = Date.now(),
): string {
  if (sub) {
    const periodOk = !sub.current_period_end || new Date(sub.current_period_end).getTime() > now;
    if ((ACTIVE.has(sub.status) || sub.status === "canceled") && periodOk) return sub.plan_key;
  } else if (profile?.is_internal && profile.plan_key) {
    return profile.plan_key;
  }
  return "free";
}

/** Resolve the caller's effective plan from their subscription row (source of truth). */
export async function getEntitlements(db: Db, userId: string, environment = "sandbox"): Promise<Entitlements> {
  const [{ data: plans }, { data: profile }, { data: sub }, { count }] = await Promise.all([
    db.from("plans").select("*").order("sort_order"),
    db.from("profiles").select("plan_key, is_internal").eq("id", userId).maybeSingle(),
    db
      .from("subscriptions")
      .select("*")
      .eq("user_id", userId)
      .eq("environment", environment)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db.from("radars").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "active"),
  ]);

  const allPlans = (plans ?? []) as PlanRow[];
  const free = allPlans.find((p) => p.key === "free")!;

  const planKey = resolveEffectivePlanKey(profile, sub);
  const plan = allPlans.find((p) => p.key === planKey) ?? free;

  let alertsThisMonth = 0;
  if (plan.max_alerts_per_month !== null) {
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const { count: alertCount } = await db
      .from("alerts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", monthStart.toISOString());
    alertsThisMonth = alertCount ?? 0;
  }

  return {
    planKey: plan.key,
    plan,
    isInternal: Boolean(profile?.is_internal),
    radarCount: count ?? 0,
    alertsThisMonth,
    subscription: sub
      ? {
          status: sub.status,
          cancel_at_period_end: sub.cancel_at_period_end,
          current_period_end: sub.current_period_end,
          pending_plan_key: sub.pending_plan_key ?? null,
          pending_effective_at: sub.pending_effective_at ?? null,
          billing_interval: sub.billing_interval ?? "month",
          stripe_subscription_id: sub.stripe_subscription_id ?? null,
          stripe_customer_id: sub.stripe_customer_id ?? null,
        }
      : null,
  };
}

/** Remaining alert allowance for this month; null means unlimited. */
export function remainingAlerts(e: Entitlements): number | null {
  if (e.isInternal) return null;
  if (e.plan.max_alerts_per_month === null) return null;
  return Math.max(0, e.plan.max_alerts_per_month - e.alertsThisMonth);
}

/** Minimum minutes between sweeps allowed by the plan. */
export function minSweepIntervalMinutes(e: Entitlements): number {
  return e.isInternal ? 0 : e.plan.min_check_interval_minutes;
}

export type EffectiveRunLimits = {
  alertBudget: number | null;
  maxDetailFetches: number | undefined;
  minCheckIntervalMinutes: number;
  priority: boolean;
};

/** The same effective plan limits for manual, scheduled and continued sweeps. */
export function effectiveRunLimits(e: Entitlements): EffectiveRunLimits {
  return {
    alertBudget: remainingAlerts(e),
    maxDetailFetches: e.isInternal ? undefined : e.plan.max_detail_fetches,
    minCheckIntervalMinutes: minSweepIntervalMinutes(e),
    priority: e.isInternal || e.plan.priority_processing,
  };
}

export function radarIdsBeyondLimit(radarIdsOldestFirst: string[], maxRadars: number, isInternal: boolean): string[] {
  return isInternal ? [] : radarIdsOldestFirst.slice(maxRadars);
}

/** Keep the oldest active radars; pause — never delete — anything beyond the plan. */
export async function pauseRadarsBeyondLimit(db: Db, userId: string, e: Entitlements): Promise<string[]> {
  if (e.isInternal) return [];
  const { data, error } = await db
    .from("radars")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error(error.message);
  const overLimit = radarIdsBeyondLimit(
    (data ?? []).map((row: { id: string }) => row.id),
    e.plan.max_radars,
    e.isInternal,
  );
  if (overLimit.length === 0) return [];
  const { data: paused, error: pauseError } = await db
    .from("radars")
    .update({ status: "paused" })
    .eq("user_id", userId)
    .eq("status", "active")
    .in("id", overLimit)
    .select("id");
  if (pauseError) throw new Error(pauseError.message);
  const pausedIds = (paused ?? []).map((row: { id: string }) => row.id);
  if (pausedIds.length > 0) {
    console.info(JSON.stringify({ event: "plan_radar_cap_pause", user_id: userId, radar_ids: pausedIds }));
  }
  return pausedIds;
}

/** Internal accounts are an explicit, observable exception — never a hidden bypass. */
export function logInternalExemption(e: Entitlements, operation: string, radarId: string): void {
  if (!e.isInternal) return;
  console.info(JSON.stringify({
    event: "internal_plan_exemption",
    operation,
    radar_id: radarId,
  }));
}
