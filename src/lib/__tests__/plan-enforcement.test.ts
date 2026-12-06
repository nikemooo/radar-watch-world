import { describe, expect, it } from "vitest";
import { computeNextRunAt } from "@/lib/monitoring/schedule";
import {
  effectiveRunLimits,
  radarIdsBeyondLimit,
  remainingAlerts,
  resolveEffectivePlanKey,
  type Entitlements,
} from "@/lib/billing/entitlements.server";

const NOW = "2026-12-06T12:00:00.000Z";

function entitlement(input: {
  maxAlerts: number | null;
  alertsThisMonth: number;
  minInterval: number;
  isInternal?: boolean;
}): Entitlements {
  return {
    planKey: "free",
    plan: {
      max_alerts_per_month: input.maxAlerts,
      min_check_interval_minutes: input.minInterval,
      max_detail_fetches: 25,
      priority_processing: false,
    },
    isInternal: input.isInternal ?? false,
    alertsThisMonth: input.alertsThisMonth,
  } as Entitlements;
}

describe("effective plan enforcement", () => {
  it("treats a subscription whose period ended as Free", () => {
    const sub = { plan_key: "pro_plus", status: "active", current_period_end: "2026-12-05T23:59:59.000Z" };
    expect(resolveEffectivePlanKey(null, sub, Date.parse(NOW))).toBe("free");
  });

  it("keeps Free, Lite and Plus smart sweeps at least 1,440 minutes apart", () => {
    expect(computeNextRunAt("smart", NOW, "active", 1440)).toBe("2026-12-07T12:00:00.000Z");
  });

  it("keeps Pro and Pro+ smart sweeps at their 720 and 360 minute minimums", () => {
    expect(computeNextRunAt("smart", NOW, "active", 720)).toBe("2026-12-07T00:00:00.000Z");
    expect(computeNextRunAt("smart", NOW, "active", 360)).toBe("2026-12-06T18:00:00.000Z");
  });

  it("never shortens a weekly radar to the plan minimum", () => {
    expect(computeNextRunAt("weekly", NOW, "active", 1440)).toBe("2026-12-13T12:00:00.000Z");
  });

  it("keeps the oldest two Free radars and pauses only newer excess radars", () => {
    expect(radarIdsBeyondLimit(["oldest", "second", "third", "fourth"], 2, false)).toEqual(["third", "fourth"]);
  });

  it("never applies the active-radar cap to the internal test account", () => {
    expect(radarIdsBeyondLimit(["oldest", "second", "third"], 2, true)).toEqual([]);
  });

  it("gives a Free account with 8 December alerts no remaining budget out of 5", () => {
    const e = entitlement({ maxAlerts: 5, alertsThisMonth: 8, minInterval: 1440 });
    expect(remainingAlerts(e)).toBe(0);
    expect(effectiveRunLimits(e).alertBudget).toBe(0);
  });

  it("gives Lite one remaining alert when 14 of 15 are used", () => {
    const e = entitlement({ maxAlerts: 15, alertsThisMonth: 14, minInterval: 1440 });
    expect(remainingAlerts(e)).toBe(1);
  });

  it("makes the internal test-account exception explicit and unlimited", () => {
    const e = entitlement({ maxAlerts: 5, alertsThisMonth: 8, minInterval: 1440, isInternal: true });
    expect(effectiveRunLimits(e)).toEqual({
      alertBudget: null,
      maxDetailFetches: undefined,
      minCheckIntervalMinutes: 0,
      priority: true,
    });
  });
});
