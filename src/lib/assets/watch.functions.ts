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
    const { findAsset } = await import("./catalog");
    if (!findAsset(data.assetId)) return { error: "unknown_asset" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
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
  .handler(async ({ context }): Promise<{ limit: number; planKey: string; delayMinutes: number }> => {
    const userId = (context as { userId: string }).userId;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ getEntitlements }, { watchLimit, deliveryDelayMs }] = await Promise.all([
      import("@/lib/billing/entitlements.server"),
      import("./plan-limits"),
    ]);
    const e = await getEntitlements(supabaseAdmin as any, userId);
    return {
      limit: e.isInternal ? 30 : watchLimit(e.planKey),
      planKey: e.planKey,
      delayMinutes: Math.round(deliveryDelayMs(e.planKey) / 60_000),
    };
  });

/** Save how sensitive asset alerts should be (low / balanced / high). */
export const setAssetSensitivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { sensitivity: string }) => ({ sensitivity: String(input?.sensitivity ?? "") }))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const userId = (context as { userId: string }).userId;
    const { asSensitivity } = await import("./sensitivity");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await (supabaseAdmin as any)
      .from("asset_settings")
      .upsert({ user_id: userId, sensitivity: asSensitivity(data.sensitivity), updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    return { ok: true };
  });

const MAX_CUSTOM_FEEDS = 3;

/** Add a news source (RSS address). Paid plans only; max 3; address is validated. */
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
    if ((count ?? 0) >= MAX_CUSTOM_FEEDS) return { error: "limit" };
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
