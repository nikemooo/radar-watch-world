import type { SupabaseClient } from "@supabase/supabase-js";
import { parseFeed } from "./news";
import { validateFeedUrl } from "./feed-url";
import { deliveryDelayMs } from "./plan-limits";

type Db = SupabaseClient<any, any, any>;

export const FEED_CHECK_INTERVAL_MS = 15 * 60_000;
const MAX_FEEDS_PER_TICK = 10;
const MAX_ITEMS_PER_FEED = 3;

/**
 * Poll user-added sources. No AI: a new item becomes a plain alert with the
 * headline and a link. Free plans see items after the usual delay.
 */
export async function pollCustomFeeds(
  db: Db,
  options: { now?: number; fetchText?: (url: string) => Promise<string | null> } = {},
): Promise<{ checked: number; alerts: number }> {
  const now = options.now ?? Date.now();
  const out = { checked: 0, alerts: 0 };
  const fetchText =
    options.fetchText ??
    (async (url: string) => {
      try {
        const res = await fetch(url, {
          redirect: "error",
          signal: AbortSignal.timeout(6000),
          headers: { "User-Agent": "RadarBot/1.0 (+https://radar-watch-world.lovable.app/support)" },
        });
        if (!res.ok) return null;
        const text = await res.text();
        return text.length > 2_000_000 ? null : text;
      } catch {
        return null;
      }
    });

  const { data: feeds } = await db
    .from("custom_feeds")
    .select("*")
    .or(`last_checked_at.is.null,last_checked_at.lt.${new Date(now - FEED_CHECK_INTERVAL_MS).toISOString()}`)
    .order("last_checked_at", { ascending: true, nullsFirst: true })
    .limit(MAX_FEEDS_PER_TICK);

  const { getEntitlements } = await import("../billing/entitlements.server");
  for (const feed of feeds ?? []) {
    // Claim first so overlapping ticks do not poll the same feed twice.
    const { data: claimed } = await db
      .from("custom_feeds")
      .update({ last_checked_at: new Date(now).toISOString() })
      .eq("id", feed.id)
      .eq("last_checked_at", feed.last_checked_at)
      .select("id");
    if (feed.last_checked_at !== null && (!claimed || claimed.length === 0)) continue;
    out.checked++;
    if (!validateFeedUrl(feed.url).ok) continue;
    const xml = await fetchText(feed.url);
    if (!xml) continue;

    const since = feed.last_item_at ? Date.parse(feed.last_item_at) : null;
    const items = parseFeed(xml, feed.label)
      .filter((h) => h.publishedAt !== null)
      .sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
    const newest = items[0]?.publishedAt ?? null;
    if (newest !== null) await db.from("custom_feeds").update({ last_item_at: new Date(newest).toISOString() }).eq("id", feed.id);
    // First poll only sets the starting point, so adding a feed never floods the inbox.
    if (since === null) continue;

    const fresh = items.filter((h) => (h.publishedAt ?? 0) > since && now - (h.publishedAt ?? 0) < 24 * 3_600_000).slice(0, MAX_ITEMS_PER_FEED);
    if (fresh.length === 0) continue;
    const plan = (await getEntitlements(db, feed.user_id)).planKey;
    const delay = deliveryDelayMs(plan);
    for (const h of fresh) {
      if (now - (h.publishedAt ?? now) < delay) {
        // Not yet due: step the cursor back so the item is picked up on a later poll.
        await db.from("custom_feeds").update({ last_item_at: new Date((h.publishedAt ?? now) - 1).toISOString() }).eq("id", feed.id);
        continue;
      }
      const { error } = await db.from("alerts").insert({
        user_id: feed.user_id,
        radar_id: null,
        title: h.title.slice(0, 160),
        summary: `New from ${feed.label}.`,
        importance: "interesting",
        confidence: 0.5,
        sources: [{ title: `${feed.label}: ${h.title}`, url: h.url }],
        event_type: "custom_source",
        status: "new",
        baseline: { feed_id: feed.id },
      } as never);
      if (!error) out.alerts++;
    }
  }
  return out;
}
