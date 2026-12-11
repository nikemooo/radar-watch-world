import { describe, expect, it } from "vitest";
import { asSensitivity, passesSensitivity } from "../assets/sensitivity";
import { validateFeedUrl } from "../assets/feed-url";
import { localTime } from "../assets/weekly.server";
import { pollCustomFeeds } from "../assets/custom-feeds.server";

describe("sensitivity", () => {
  it("filters by strength", () => {
    expect(passesSensitivity(3, "low")).toBe(false);
    expect(passesSensitivity(4, "low")).toBe(true);
    expect(passesSensitivity(1, "balanced")).toBe(false);
    expect(passesSensitivity(2, "balanced")).toBe(true);
    expect(passesSensitivity(1, "high")).toBe(true);
  });
  it("falls back to balanced", () => {
    expect(asSensitivity("nonsense")).toBe("balanced");
    expect(asSensitivity("low")).toBe("low");
  });
});

describe("feed url validation", () => {
  it("accepts plain public https", () => {
    expect(validateFeedUrl("https://www.riksbank.se/feed.xml").ok).toBe(true);
  });
  it.each([
    "http://example.org/feed",
    "https://127.0.0.1/feed",
    "https://10.0.0.5/feed",
    "https://localhost/feed",
    "https://intranet/feed",
    "https://printer.local/feed",
    "https://user:pw@news.org/feed",
    "https://news.org:8443/feed",
    "https://[::1]/feed",
    "javascript:alert(1)",
    "not a url",
  ])("rejects %s", (u) => {
    expect(validateFeedUrl(u).ok).toBe(false);
  });
});

describe("local time", () => {
  it("finds Sunday 18:00 in Stockholm", () => {
    // 2026-12-13 is a Sunday; 17:00Z = 18:00 CET
    expect(localTime(Date.parse("2026-12-13T17:00:00Z"), "Europe/Stockholm")).toEqual({ weekday: 0, hour: 18 });
    expect(localTime(Date.parse("2026-12-13T17:00:00Z"), "Not/AZone").weekday).toBe(-1);
  });
});

// Minimal in-memory stand-in for the parts of the query builder the poller uses.
function fakeDb(feeds: any[]) {
  const alerts: any[] = [];
  const state = feeds;
  const builder = (table: string) => {
    const q: any = {
      _filter: null as any,
      select() { return q; },
      or() { return q; },
      order() { return q; },
      limit() { return Promise.resolve({ data: table === "custom_feeds" ? state : [] }); },
      update(patch: any) { q._patch = patch; return q; },
      eq() { return q; },
      insert(row: any) { if (table === "alerts") alerts.push(row); return Promise.resolve({ error: null }); },
      maybeSingle() { return Promise.resolve({ data: null }); },
      then(res: any) { if (q._patch && table === "custom_feeds") Object.assign(state[0], q._patch); return Promise.resolve({ data: [{ id: "x" }] }).then(res); },
    };
    return q;
  };
  return { db: { from: builder } as any, alerts };
}

describe("custom feed polling", () => {
  it("does not alert on the first poll, only sets the starting point", async () => {
    const now = Date.parse("2026-12-11T12:00:00Z");
    const xml = `<rss><channel><item><title>News</title><link>https://n.org/1</link><pubDate>Fri, 11 Dec 2026 11:50:00 GMT</pubDate></item></channel></rss>`;
    const { db, alerts } = fakeDb([{ id: "f1", user_id: "u1", url: "https://n.org/feed", label: "N", last_checked_at: null, last_item_at: null }]);
    const res = await pollCustomFeeds(db, { now, fetchText: async () => xml });
    expect(res.checked).toBe(1);
    expect(alerts).toHaveLength(0);
  });
});
