import type { AssetKind, CatalogAsset } from "./catalog";

export interface Headline {
  title: string;
  url: string;
  source: string;
  publishedAt: number | null;
}

/**
 * Free feeds only. `review` marks feeds whose commercial-use terms still need a
 * human check before launch; official central-bank / agency feeds are public.
 */
export interface FeedSource {
  id: string;
  name: string;
  url: (asset: CatalogAsset) => string;
  kinds: AssetKind[] | "all";
  /** General feed: only items that mention the asset are kept (unless `keepAll`). */
  scope: "asset" | "general";
  keepAll?: boolean;
  review?: boolean;
}

export const FEEDS: FeedSource[] = [
  {
    id: "yahoo",
    name: "Yahoo Finance",
    url: (a) => `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(a.yahoo)}&region=US&lang=en-US`,
    kinds: ["stock", "crypto", "index", "commodity", "fx"],
    scope: "asset",
    review: true,
  },
  {
    id: "fed",
    name: "Federal Reserve",
    url: () => "https://www.federalreserve.gov/feeds/press_all.xml",
    kinds: ["fx", "index", "commodity", "stock", "crypto"],
    scope: "general",
    keepAll: true,
  },
  {
    id: "ecb",
    name: "European Central Bank",
    url: () => "https://www.ecb.europa.eu/rss/press.xml",
    kinds: ["fx", "index"],
    scope: "general",
    keepAll: true,
  },
  {
    id: "eia",
    name: "U.S. Energy Information Administration",
    url: () => "https://www.eia.gov/rss/todayinenergy.xml",
    kinds: ["commodity"],
    scope: "general",
  },
];

export function feedsFor(asset: CatalogAsset): FeedSource[] {
  return FEEDS.filter((f) => f.kinds === "all" || f.kinds.includes(asset.kind));
}

function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]!) : null;
}

/** Minimal RSS 2.0 / Atom reader — titles, links and dates only. */
export function parseFeed(xml: string, source: string): Headline[] {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  const out: Headline[] = [];
  for (const block of blocks) {
    const title = tag(block, "title");
    if (!title) continue;
    let url = tag(block, "link");
    if (!url) {
      const href = block.match(/<link[^>]*href=["']([^"']+)["']/i);
      url = href ? href[1]! : null;
    }
    if (!url || !/^https?:\/\//i.test(url)) continue;
    const when = tag(block, "pubDate") ?? tag(block, "published") ?? tag(block, "updated") ?? tag(block, "dc:date");
    const ts = when ? Date.parse(when) : NaN;
    out.push({ title: title.slice(0, 200), url, source, publishedAt: Number.isFinite(ts) ? ts : null });
  }
  return out;
}

/** Recent, de-duplicated headlines, newest first. General feeds must mention the asset. */
export function selectHeadlines(
  asset: CatalogAsset,
  perFeed: { feed: FeedSource; items: Headline[] }[],
  now: number,
  maxAgeMs = 12 * 3_600_000,
  limit = 8,
): Headline[] {
  const needles = [asset.symbol, asset.name.en, asset.name.sv]
    .map((n) => n.toLowerCase())
    .filter((n) => n.length >= 3);
  const seen = new Set<string>();
  const picked: Headline[] = [];
  for (const { feed, items } of perFeed) {
    for (const h of items) {
      if (h.publishedAt !== null && now - h.publishedAt > maxAgeMs) continue;
      if (feed.scope === "general" && !feed.keepAll) {
        const text = h.title.toLowerCase();
        if (!needles.some((n) => text.includes(n))) continue;
      }
      const key = h.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      picked.push(h);
    }
  }
  picked.sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
  return picked.slice(0, limit);
}
