import { describe, expect, it } from "vitest";
import { deliveryDelayMs, watchLimit } from "@/lib/assets/plan-limits";

describe("plan limits", () => {
  it("free users get alerts 20 minutes late and watch 2 assets", () => {
    expect(deliveryDelayMs("free")).toBe(20 * 60_000);
    expect(watchLimit("free")).toBe(2);
  });
  it("paid plans get alerts immediately", () => {
    for (const p of ["lite", "plus", "pro", "pro_plus"]) expect(deliveryDelayMs(p)).toBe(0);
  });
});
