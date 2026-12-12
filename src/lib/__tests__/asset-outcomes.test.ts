import { describe, expect, it } from "vitest";
import { followThroughPct, pickTick, summarise } from "@/lib/assets/outcomes";

describe("track record maths", () => {
  it("signs follow-through by flagged direction", () => {
    expect(followThroughPct("up", 100, 102)).toBeCloseTo(2);
    expect(followThroughPct("down", 100, 102)).toBeCloseTo(-2);
    expect(followThroughPct("down", 100, 97)).toBeCloseTo(3);
    expect(followThroughPct("up", 100, null)).toBeNull();
  });
  it("summarises only measured rows", () => {
    const rows = [
      { direction: "up" as const, price_at: 100, price_1h: 101, price_4h: null, price_24h: null },
      { direction: "up" as const, price_at: 100, price_1h: 99, price_4h: null, price_24h: null },
      { direction: "down" as const, price_at: 100, price_1h: null, price_4h: null, price_24h: null },
    ];
    expect(summarise(rows, "1h")).toEqual({ measured: 2, continued: 1, rate: 0.5 });
    expect(summarise(rows, "24h").rate).toBeNull();
  });
  it("picks the first tick inside the tolerance window", () => {
    const ticks = [
      { price: 1, fetched_at: "2026-01-01T00:59:00Z" },
      { price: 2, fetched_at: "2026-01-01T01:03:00Z" },
      { price: 3, fetched_at: "2026-01-01T01:20:00Z" },
    ];
    const target = Date.parse("2026-01-01T01:00:00Z");
    expect(pickTick(ticks, target, 30 * 60_000)).toBe(2);
    expect(pickTick(ticks, target, 1 * 60_000)).toBeNull();
  });
});
