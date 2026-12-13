import { describe, expect, it } from "vitest";
import { customFeedLimit, deliveryDelayMs, isProPlan, trackHistoryDays, watchLimit } from "@/lib/assets/plan-limits";
import { planFeatures } from "@/lib/billing/plan-features";
import type { TranslationKey } from "@/lib/i18n";

describe("plan limits", () => {
  it("free is 20 minutes late, Plus 5 minutes, Pro first", () => {
    expect(deliveryDelayMs("free")).toBe(20 * 60_000);
    expect(deliveryDelayMs("plus")).toBe(5 * 60_000);
    expect(deliveryDelayMs("pro")).toBe(0);
  });
  it("Pro is clearly bigger than Plus", () => {
    expect(watchLimit("free")).toBe(2);
    expect(watchLimit("plus")).toBe(10);
    expect(watchLimit("pro")).toBe(30);
    expect(customFeedLimit("free")).toBe(0);
    expect(customFeedLimit("plus")).toBe(3);
    expect(customFeedLimit("pro")).toBe(10);
    expect(trackHistoryDays("plus")).toBe(30);
    expect(trackHistoryDays("pro")).toBe(180);
    expect(isProPlan("pro")).toBe(true);
    expect(isProPlan("plus")).toBe(false);
  });
  it("unknown plans fall back to free", () => {
    expect(watchLimit("nope")).toBe(2);
    expect(deliveryDelayMs("nope")).toBe(20 * 60_000);
  });
  it("plan bullets describe assets, speed and the Pro extras", () => {
    const t = (key: TranslationKey, vars?: Record<string, string | number>) =>
      `${key}${vars ? JSON.stringify(vars) : ""}`;
    const shape = (key: string) => ({
      key, max_radars: 0, min_check_interval_minutes: 0, max_alerts_per_month: null, history_days: 0, detail_fetch_level: "standard",
    });
    const pro = planFeatures(shape("pro"), t as never).join("|");
    const plus = planFeatures(shape("plus"), t as never).join("|");
    const free = planFeatures(shape("free"), t as never).join("|");
    expect(pro).toContain("plan.a.priority");
    expect(pro).toContain("plan.a.weeklyPro");
    expect(plus).not.toContain("plan.a.priority");
    expect(plus).toContain('"count":10');
    expect(free).not.toContain("plan.a.sensitivity");
    expect(free).toContain("plan.a.speed.free");
  });
});
