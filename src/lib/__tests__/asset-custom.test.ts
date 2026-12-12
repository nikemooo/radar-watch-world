import { describe, expect, it } from "vitest";
import { isValidYahooSymbol, mapSearchResults, slugFor } from "../assets/yahoo-search";
import { findAsset } from "../assets/catalog";
import { templateDraft, templateStrength } from "../assets/analysis.server";

describe("yahoo search mapping", () => {
  const fixture = {
    quotes: [
      { symbol: "SPOT", shortname: "Spotify Technology S.A.", longname: "Spotify Technology S.A.", quoteType: "EQUITY", exchDisp: "NYSE" },
      { symbol: "DOGE-USD", shortname: "Dogecoin USD", quoteType: "CRYPTOCURRENCY" },
      { symbol: "EURNOK=X", shortname: "EUR/NOK", quoteType: "CURRENCY" },
      { symbol: "BAD SYMBOL", shortname: "x", quoteType: "EQUITY" },
      { symbol: "OPT123", shortname: "an option", quoteType: "OPTION" },
    ],
  };
  it("keeps supported instruments and drops the rest", () => {
    const hits = mapSearchResults(fixture);
    expect(hits.map((h) => [h.yahoo, h.kind])).toEqual([
      ["SPOT", "stock"],
      ["DOGE-USD", "crypto"],
      ["EURNOK=X", "fx"],
    ]);
    expect(hits[2]!.symbol).toBe("EURNOK");
  });
  it("survives garbage", () => {
    expect(mapSearchResults(null)).toEqual([]);
    expect(mapSearchResults({ quotes: "no" })).toEqual([]);
  });
  it("validates symbols and builds ids", () => {
    expect(isValidYahooSymbol("SAAB-B.ST")).toBe(true);
    expect(isValidYahooSymbol("a b")).toBe(false);
    expect(isValidYahooSymbol("../etc")).toBe(false);
    expect(slugFor("BTC-USD")).toBe("y:btc-usd");
  });
});

describe("template alerts (no AI)", () => {
  const asset = findAsset("tsla")!;
  const trig = { window_kind: "short", direction: "down", change_pct: -3.4, price_from: 300, price_to: 289.8 };
  it("scales strength with how far the move exceeds the threshold", () => {
    expect(templateStrength("stock", "short", 1.6)).toBe(2);
    expect(templateStrength("stock", "short", 3.4)).toBe(4);
    expect(templateStrength("stock", "short", 5)).toBe(5);
  });
  it("states numbers and never claims a cause", () => {
    const d = templateDraft(asset, trig, 0);
    expect(d.direction).toBe("down");
    expect(d.headline_en).toContain("-3.4%");
    expect(d.summary_en).toContain("cause is unclear");
    expect(d.summary_sv).toContain("orsaken är oklar");
    expect(templateDraft(asset, trig, 2).summary_en).toContain("has not analysed the cause");
  });
});

import { FREE_AI_POOL_PER_DAY, MAX_AI_ANALYSES_PER_DAY, FREE_POOL_MARK } from "../assets/analysis.server";
describe("AI cost guards", () => {
  it("keeps the free launch pool inside the global ceiling", () => {
    expect(FREE_AI_POOL_PER_DAY).toBeGreaterThanOrEqual(0);
    expect(FREE_AI_POOL_PER_DAY).toBeLessThan(MAX_AI_ANALYSES_PER_DAY);
    expect(FREE_POOL_MARK.startsWith(":")).toBe(true);
  });
});

import { ALWAYS_ON_ASSET_IDS, POPULAR_ASSET_IDS } from "../assets/catalog";
describe("launch content", () => {
  it("offers five popular assets that all exist and are always analysed", () => {
    expect(POPULAR_ASSET_IDS).toHaveLength(5);
    for (const id of POPULAR_ASSET_IDS) {
      expect(findAsset(id)).toBeDefined();
      expect(ALWAYS_ON_ASSET_IDS).toContain(id);
    }
  });
});
