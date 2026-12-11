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
