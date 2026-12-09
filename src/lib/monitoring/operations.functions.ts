import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export async function operatorAccess(
  db: SupabaseClient<Database>,
  userId: string,
): Promise<boolean> {
  const { data, error } = await db
    .from("monitoring_operators")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Operational access unavailable");
  return data?.user_id === userId;
}
export const getMonitoringAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => operatorAccess(context.supabase, context.userId));
export const getMonitoringOperations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await operatorAccess(context.supabase, context.userId))) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { readOperationalStatus, refreshDriftWarnings, readCostUsage } = await import("./operations.server");
    const [snapshot, costs] = await Promise.all([readOperationalStatus(supabaseAdmin),readCostUsage(supabaseAdmin)]);
    const warnings = await refreshDriftWarnings(supabaseAdmin, snapshot);
    return { ...snapshot, warnings, costs };
  });
