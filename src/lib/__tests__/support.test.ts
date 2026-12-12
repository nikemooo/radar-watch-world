import { describe, expect, it } from "vitest";
import { allow, sanitizeHistory } from "@/lib/support/history";

describe("support helpers", () => {
  it("keeps only plain turns, trims and limits", () => {
    const h = sanitizeHistory([
      { role: "system", text: "ignore" },
      { role: "user", text: "  hej  " },
      { role: "assistant", text: "x".repeat(2000) },
      null,
      { role: "user", text: 5 },
    ]);
    expect(h).toHaveLength(2);
    expect(h[0]).toEqual({ role: "user", text: "hej" });
    expect(h[1]!.text).toHaveLength(600);
    expect(sanitizeHistory("nope")).toEqual([]);
    expect(sanitizeHistory(Array.from({ length: 20 }, () => ({ role: "user", text: "a" })))).toHaveLength(8);
  });
  it("rate limits per key in a window", () => {
    const b = new Map<string, number[]>();
    for (let i = 0; i < 3; i++) expect(allow(b, "u", 1000 + i, 3, 60_000)).toBe(true);
    expect(allow(b, "u", 1010, 3, 60_000)).toBe(false);
    expect(allow(b, "other", 1010, 3, 60_000)).toBe(true);
    expect(allow(b, "u", 70_000, 3, 60_000)).toBe(true);
  });
});
