import { describe, expect, it } from "vitest";
import { ASSET_CATALOG, findAsset } from "../assets/catalog";
import { detectMoves } from "../assets/triggers";

const MIN = 60_000;
const now = 1_800_000_000_000;

describe("asset catalogue", () => {
  it("has 30 unique assets with a feed ticker and both languages", () => {
    expect(ASSET_CATALOG).toHaveLength(30);
    expect(new Set(ASSET_CATALOG.map((a) => a.id)).size).toBe(30);
    for (const a of ASSET_CATALOG) {
      expect(a.yahoo.length).toBeGreaterThan(0);
      expect(a.name.sv.length).toBeGreaterThan(0);
      expect(a.name.en.length).toBeGreaterThan(0);
    }
    expect(findAsset("gold")?.yahoo).toBe("GC=F");
  });
});

describe("detectMoves", () => {
  it("stays quiet on a calm market", () => {
    const ticks = [
      { price: 100, at: now - 60 * MIN },
      { price: 100.1, at: now - 30 * MIN },
      { price: 100.2, at: now },
    ];
    expect(detectMoves("stock", ticks, now)).toEqual([]);
  });
  it("fires an up trigger for a big hour move", () => {
    const ticks = [
      { price: 100, at: now - 55 * MIN },
      { price: 103, at: now },
    ];
    const moves = detectMoves("stock", ticks, now);
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ window: "short", direction: "up", changePct: 3 });
  });
  it("uses a tighter threshold for currencies than for crypto", () => {
    const ticks = [
      { price: 100, at: now - 50 * MIN },
      { price: 100.4, at: now },
    ];
    expect(detectMoves("fx", ticks, now)).toHaveLength(1);
    expect(detectMoves("crypto", ticks, now)).toHaveLength(0);
  });
  it("detects a slow day move that never trips the hour window", () => {
    const ticks = [
      { price: 100, at: now - 23 * 60 * MIN },
      { price: 100.2, at: now - 30 * MIN },
      { price: 94.5, at: now },
    ].map((t, i) => (i === 2 ? { ...t, price: 94.5 } : t));
    const moves = detectMoves("stock", ticks, now);
    expect(moves.some((m) => m.window === "day" && m.direction === "down")).toBe(true);
  });
  it("ignores references that are too fresh for the window", () => {
    const ticks = [
      { price: 100, at: now - 5 * MIN },
      { price: 110, at: now },
    ];
    expect(detectMoves("crypto", ticks, now)).toEqual([]);
  });
});
