import type { CatalogAsset } from "./catalog";
import { feedsFor, parseFeed, selectHeadlines, type Headline } from "./news";

const TIMEOUT_MS = 6000;

/** Free RSS headlines for an asset. Never throws; a dead feed just contributes nothing. */
export async function fetchHeadlines(asset: CatalogAsset, now = Date.now()): Promise<Headline[]> {
  const feeds = feedsFor(asset);
  const perFeed = await Promise.all(
    feeds.map(async (feed) => {
      try {
        const res = await fetch(feed.url(asset), {
          signal: AbortSignal.timeout(TIMEOUT_MS),
          headers: { "User-Agent": "RadarBot/1.0 (+https://radar-watch-world.lovable.app/support)" },
        });
        if (!res.ok) return { feed, items: [] as Headline[] };
        return { feed, items: parseFeed(await res.text(), feed.name) };
      } catch {
        return { feed, items: [] as Headline[] };
      }
    }),
  );
  return selectHeadlines(asset, perFeed, now);
}
