import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Tables whose rows are owned by a user through a plain `user_id` column (most
// have no foreign key to auth.users, so deleting the login alone would leave
// the data behind). Order matters only for readability: radars cascade to most
// radar-scoped rows, and cost_events is detached first because it references
// radars and monitor_runs without cascading.
const USER_TABLES = [
  "asset_watches",
  "asset_settings",
  "custom_feeds",
  "asset_deliveries",
  "push_outbox",
  "push_devices",
  "alert_decisions",
  "alerts",
  "finding_changes",
  "finding_verifications",
  "findings",
  "reports",
  "research_sources",
  "run_checkpoints",
  "source_fetch_stats",
  "url_fetch_state",
  "market_events",
  "market_observations",
  "monitor_runs",
  "radars",
  "analytics_events",
  "monitoring_operators",
  "user_roles",
] as const;

/**
 * Permanently deletes the signed-in user's account and data. Required by the
 * App Store (account deletion must be possible inside the app).
 *
 * Active Stripe subscriptions are cancelled first; if that fails nothing is
 * deleted, so nobody is left paying for an account that no longer exists.
 * Cost-journal rows are kept without any link to the person (they contain no
 * personal content and feed the monthly budget).
 */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { confirm?: boolean } | undefined) => ({ confirm: input?.confirm === true }))
  .handler(async ({ data, context }): Promise<{ ok: true } | { error: string }> => {
    if (!data.confirm) return { error: "Deletion was not confirmed." };
    const userId = (context as { userId: string }).userId;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;

    // 1. Stop billing.
    const { data: subs, error: subsError } = await db
      .from("subscriptions")
      .select("stripe_subscription_id, environment, status")
      .eq("user_id", userId);
    if (subsError) return { error: "Could not read your subscription. Nothing was deleted." };
    const { createStripeClient } = await import("@/lib/stripe.server");
    for (const sub of (subs ?? []) as Array<{ stripe_subscription_id: string | null; environment: "sandbox" | "live"; status: string | null }>) {
      if (!sub.stripe_subscription_id || sub.status === "canceled") continue;
      try {
        await createStripeClient(sub.environment).subscriptions.cancel(sub.stripe_subscription_id);
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code !== "resource_missing") {
          return { error: "Could not cancel your subscription. Nothing was deleted; please contact support." };
        }
      }
    }

    // 2. Detach the cost journal from the person (keeps budget totals intact).
    const detach = await db
      .from("cost_events")
      .update({ user_id: null, radar_id: null, run_id: null })
      .eq("user_id", userId);
    if (detach.error) return { error: "Could not remove your data. Nothing was deleted; please contact support." };

    // 3. Delete the user's data.
    for (const table of USER_TABLES) {
      const res = await db.from(table).delete().eq("user_id", userId);
      if (res.error) return { error: `Could not remove your data (${table}). Please contact support.` };
    }
    for (const step of [
      db.from("subscriptions").delete().eq("user_id", userId),
      db.from("profiles").delete().eq("id", userId),
    ]) {
      const res = await step;
      if (res.error) return { error: "Could not remove your profile. Please contact support." };
    }

    // 4. Delete the login itself.
    const { error: authError } = await db.auth.admin.deleteUser(userId);
    if (authError) return { error: "Your data was removed but the login could not be deleted. Please contact support." };
    return { ok: true };
  });
