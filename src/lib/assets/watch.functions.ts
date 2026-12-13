import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Start or stop watching an asset, enforcing the plan's asset limit on the
 * server (the page also shows it, but only this check is binding).
 */
export const setAssetWatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { assetId: string; on: boolean }) => ({
    assetId: String(input?.assetId ?? ""),
    on: input?.on === true,
  }))
  .handler(async ({ data, context }): Promise<{ ok: true } | { error: "unknown_asset" | "limit"; limit?: number }> => {
    const userId = (context as { userId: string }).userId;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { loadAssetMap } = await import("./registry.server");
    if (!(await loadAssetMap(db)).has(data.assetId)) return { error: "unknown_asset" };
    if (!data.on) {
      await db.from("asset_watches").delete().eq("user_id", userId).eq("asset_id", data.assetId);
      return { ok: true };
    }
    const [{ getEntitlements }, { watchLimit }] = await Promise.all([
      import("@/lib/billing/entitlements.server"),
      import("./plan-limits"),
    ]);
    const entitlements = await getEntitlements(db, userId);
    const limit = entitlements.isInternal ? 30 : watchLimit(entitlements.planKey);
    const { count } = await db.from("asset_watches").select("asset_id", { count: "exact", head: true }).eq("user_id", userId);
    if ((count ?? 0) >= limit) return { error: "limit", limit };
    await db.from("asset_watches").upsert({ user_id: userId, asset_id: data.assetId }, { onConflict: "user_id,asset_id" });
    return { ok: true };
  });

/** The plan's asset limit, for the page to display. */
export const getAssetLimit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ limit: number; planKey: string; delayMinutes: number; historyDays: number; isPro: boolean }> => {
    const userId = (context as { userId: string }).userId;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ getEntitlements }, { watchLimit, deliveryDelayMs, trackHistoryDays, isProPlan }] = await Promise.all([
      import("@/lib/billing/entitlements.server"),
      import("./plan-limits"),
    ]);
    const e = await getEntitlements(supabaseAdmin as any, userId);
    return {
      limit: e.isInternal ? 30 : watchLimit(e.planKey),
      planKey: e.planKey,
      delayMinutes: Math.round(deliveryDelayMs(e.planKey) / 60_000),
      historyDays: trackHistoryDays(e.planKey),
      isPro: isProPlan(e.planKey),
    };
  });

/** Save how sensitive asset alerts should be (low / balanced / high). */
export const setAssetSensitivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { sensitivity: string }) => ({ sensitivity: String(input?.sensitivity ?? "") }))
  .handler(async ({ data, context }): Promise<{ ok: true } | { error: "paid_only" }> => {
    const userId = (context as { userId: string }).userId;
    const { asSensitivity } = await import("./sensitivity");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Sensitivity is a paid feature; free accounts stay on "balanced".
    const { getEntitlements } = await import("@/lib/billing/entitlements.server");
    const e = await getEntitlements(supabaseAdmin as any, userId);
    if (e.planKey === "free" && !e.isInternal && asSensitivity(data.sensitivity) !== "balanced") {
      return { error: "paid_only" };
    }
    await (supabaseAdmin as any)
      .from("asset_settings")
      .upsert({ user_id: userId, sensitivity: asSensitivity(data.sensitivity), updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    return { ok: true };
  });

/** Add a news source (RSS address). Paid plans only (Plus 3, Pro 10); address is validated. */
export const addCustomFeed = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { url: string; label: string }) => ({
    url: String(input?.url ?? ""),
    label: String(input?.label ?? "").trim().slice(0, 80),
  }))
  .handler(async ({ data, context }): Promise<{ ok: true } | { error: "paid_only" | "limit" | "invalid_url" | "not_a_feed" | "label" }> => {
    const userId = (context as { userId: string }).userId;
    if (!data.label) return { error: "label" };
    const { validateFeedUrl } = await import("./feed-url");
    const checked = validateFeedUrl(data.url);
    if (!checked.ok) return { error: "invalid_url" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { getEntitlements } = await import("@/lib/billing/entitlements.server");
    const e = await getEntitlements(db, userId);
    if (e.planKey === "free" && !e.isInternal) return { error: "paid_only" };
    const { count } = await db.from("custom_feeds").select("id", { count: "exact", head: true }).eq("user_id", userId);
    const { customFeedLimit } = await import("./plan-limits");
    if ((count ?? 0) >= Math.max(customFeedLimit(e.planKey), e.isInternal ? 10 : 0)) return { error: "limit" };
    // Must actually look like a feed before we store it.
    try {
      const res = await fetch(checked.url, { redirect: "error", signal: AbortSignal.timeout(6000) });
      const { parseFeed } = await import("./news");
      if (!res.ok || parseFeed(await res.text(), data.label).length === 0) return { error: "not_a_feed" };
    } catch {
      return { error: "not_a_feed" };
    }
    await db.from("custom_feeds").upsert({ user_id: userId, url: checked.url, label: data.label }, { onConflict: "user_id,url" });
    return { ok: true };
  });

const MAX_CUSTOM_ASSETS = 300;

/** Search any listed instrument by name or ticker (free Yahoo search). */
export const searchAssets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { query: string }) => ({ query: String(input?.query ?? "").trim().slice(0, 40) }))
  .handler(async ({ data }): Promise<{ hits: import("./yahoo-search").SearchHit[] }> => {
    if (data.query.length < 2) return { hits: [] };
    try {
      const res = await fetch(
        `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(data.query)}&quotesCount=8&newsCount=0`,
        { signal: AbortSignal.timeout(6000), headers: { "User-Agent": "Mozilla/5.0 (compatible; RadarBot/1.0)" } },
      );
      if (!res.ok) return { hits: [] };
      const { mapSearchResults } = await import("./yahoo-search");
      return { hits: mapSearchResults(await res.json()) };
    } catch {
      return { hits: [] };
    }
  });

/** Add any instrument as a watchable asset and start watching it. Plan limits apply. */
export const addCustomAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { yahoo: string }) => ({ yahoo: String(input?.yahoo ?? "").trim() }))
  .handler(async ({ data, context }): Promise<{ ok: true; assetId: string } | { error: "invalid" | "unknown_symbol" | "limit" | "capacity"; limit?: number }> => {
    const userId = (context as { userId: string }).userId;
    const { isValidYahooSymbol, mapSearchResults, slugFor } = await import("./yahoo-search");
    if (!isValidYahooSymbol(data.yahoo)) return { error: "invalid" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const id = slugFor(data.yahoo);

    const { data: existing } = await db.from("custom_assets").select("id").eq("id", id).maybeSingle();
    if (!existing) {
      const { count } = await db.from("custom_assets").select("id", { count: "exact", head: true });
      if ((count ?? 0) >= MAX_CUSTOM_ASSETS) return { error: "capacity" };
      // Never trust the browser: re-resolve the symbol with the search feed and require a live price.
      let hit: import("./yahoo-search").SearchHit | undefined;
      try {
        const res = await fetch(
          `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(data.yahoo)}&quotesCount=8&newsCount=0`,
          { signal: AbortSignal.timeout(6000), headers: { "User-Agent": "Mozilla/5.0 (compatible; RadarBot/1.0)" } },
        );
        hit = mapSearchResults(await res.json()).find((h) => h.yahoo.toLowerCase() === data.yahoo.toLowerCase());
        const { yahooQuote } = await import("@/lib/market/yahoo.server");
        if (!hit || !(await yahooQuote(hit.yahoo))) return { error: "unknown_symbol" };
      } catch {
        return { error: "unknown_symbol" };
      }
      await db.from("custom_assets").upsert(
        { id, yahoo: hit.yahoo, symbol: hit.symbol, name: hit.name, kind: hit.kind, created_by: userId },
        { onConflict: "id", ignoreDuplicates: true },
      );
    }
    const [{ getEntitlements }, { watchLimit }] = await Promise.all([
      import("@/lib/billing/entitlements.server"),
      import("./plan-limits"),
    ]);
    const e = await getEntitlements(db, userId);
    const limit = e.isInternal ? 30 : watchLimit(e.planKey);
    const { data: mine } = await db.from("asset_watches").select("asset_id").eq("user_id", userId);
    const already = (mine ?? []).some((r: { asset_id: string }) => r.asset_id === id);
    if (!already && (mine ?? []).length >= limit) return { error: "limit", limit };
    await db.from("asset_watches").upsert({ user_id: userId, asset_id: id }, { onConflict: "user_id,asset_id" });
    return { ok: true, assetId: id };
  });

/** Hide or show one asset in the Market Pulse feed. */
export const setPulseHidden = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { assetId: string; hidden: boolean }) => ({
    assetId: String(input?.assetId ?? "").slice(0, 40),
    hidden: input?.hidden === true,
  }))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const userId = (context as { userId: string }).userId;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: row } = await db.from("asset_settings").select("hidden_assets").eq("user_id", userId).maybeSingle();
    const current: string[] = row?.hidden_assets ?? [];
    const next = data.hidden ? [...new Set([...current, data.assetId])].slice(0, 100) : current.filter((id) => id !== data.assetId);
    await db.from("asset_settings").upsert({ user_id: userId, hidden_assets: next, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    return { ok: true };
  });
