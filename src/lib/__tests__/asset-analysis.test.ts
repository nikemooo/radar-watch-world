import { describe, expect, it } from "vitest";
import { parseFeed, selectHeadlines, FEEDS } from "../assets/news";
import { findAsset } from "../assets/catalog";
import { deliveryDelayMs, watchLimit, FREE_DELAY_MS } from "../assets/plan-limits";
import { buildPrompt, clampDraft } from "../assets/analysis.server";
import { importanceFor } from "../assets/fanout.server";

const now = Date.parse("2026-12-11T12:00:00Z");
const rss = `<?xml version="1.0"?><rss><channel>
<item><title><![CDATA[NVIDIA beats estimates &amp; raises outlook]]></title><link>https://example.com/a</link><pubDate>Fri, 11 Dec 2026 11:30:00 GMT</pubDate></item>
<item><title>Old story</title><link>https://example.com/b</link><pubDate>Mon, 01 Dec 2026 11:30:00 GMT</pubDate></item>
<item><title>Bad link</title><link>javascript:alert(1)</link></item>
</channel></rss>`;

describe("feed parsing", () => {
  it("reads items, decodes entities and rejects non-http links", () => {
    const items = parseFeed(rss, "Test");
    expect(items).toHaveLength(2);
    expect(items[0]!.title).toBe("NVIDIA beats estimates & raises outlook");
    expect(items[0]!.publishedAt).toBe(Date.parse("2026-12-11T11:30:00Z"));
  });
  it("reads Atom entries", () => {
    const atom = `<feed><entry><title>Rates held</title><link href="https://example.com/x"/><updated>2026-12-11T10:00:00Z</updated></entry></feed>`;
    expect(parseFeed(atom, "ECB")[0]).toMatchObject({ title: "Rates held", url: "https://example.com/x" });
  });
  it("keeps only recent items and requires a mention on general feeds", () => {
    const asset = findAsset("nvda")!;
    const yahoo = FEEDS.find((f) => f.id === "yahoo")!;
    const eia = FEEDS.find((f) => f.id === "eia")!;
    const picked = selectHeadlines(
      asset,
      [
        { feed: yahoo, items: parseFeed(rss, "Yahoo Finance") },
        { feed: eia, items: [{ title: "Crude stocks fall", url: "https://e.com/1", source: "EIA", publishedAt: now - 3600_000 }] },
      ],
      now,
    );
    expect(picked.map((h) => h.title)).toEqual(["NVIDIA beats estimates & raises outlook"]);
  });
});

describe("plan limits", () => {
  it("delays free alerts only", () => {
    expect(deliveryDelayMs("free")).toBe(FREE_DELAY_MS);
    expect(deliveryDelayMs("pro")).toBe(0);
    expect(FREE_DELAY_MS).toBeGreaterThanOrEqual(15 * 60_000);
    expect(FREE_DELAY_MS).toBeLessThanOrEqual(30 * 60_000);
  });
  it("gives free users 2 assets and the top plan 30", () => {
    expect(watchLimit("free")).toBe(2);
    expect(watchLimit("pro_plus")).toBe(30);
    expect(watchLimit("unknown")).toBe(2);
  });
});

describe("analysis helpers", () => {
  it("builds a prompt with the numbers and headlines, or says there are none", () => {
    const asset = findAsset("gold")!;
    const trig = { window_kind: "short", direction: "up", change_pct: 1.4, price_from: 2000, price_to: 2028 };
    expect(buildPrompt(asset, trig, [])).toContain("(no recent headlines found)");
    const p = buildPrompt(asset, trig, [{ title: "Fed cuts", url: "https://x.y", source: "Fed", publishedAt: now }]);
    expect(p).toContain("+1.4%");
    expect(p).toContain("[Fed] Fed cuts");
  });
  it("clamps strength and length", () => {
    const d = clampDraft({ direction: "up", strength: 9, headline_en: "x".repeat(300), headline_sv: "y", summary_en: "z", summary_sv: "w" });
    expect(d.strength).toBe(5);
    expect(d.headline_en.length).toBe(120);
  });
  it("maps strength to alert importance", () => {
    expect([1, 2, 4, 5].map(importanceFor)).toEqual(["minor", "interesting", "important", "critical"]);
  });
});
