import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { CostBudgetError } from "./budget-errors";

export type BudgetDecision = { allowed: boolean; reason: string | null };
function decision(value: Json): BudgetDecision {
  if (!value || typeof value !== "object" || Array.isArray(value) || typeof value["allowed"] !== "boolean")
    throw new Error("Cost budget response invalid");
  const reason = value["reason"];
  return { allowed: value["allowed"], reason: typeof reason === "string" ? reason : null };
}

export async function checkBudgetStart(radarId: string): Promise<BudgetDecision> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("check_cost_budget", { p_radar_id: radarId });
  if (error) throw new Error("Cost budget check unavailable");
  return decision(data);
}

export async function assertBudgetStart(radarId: string): Promise<void> {
  const result = await checkBudgetStart(radarId);
  if (!result.allowed) throw new CostBudgetError(result.reason ?? "monthly_budget_exhausted");
}

export async function reserveCost(db: SupabaseClient<Database>, event: Json, units: number): Promise<void> {
  const { data, error } = await db.rpc("reserve_cost_event", { p_event: event, p_units: units });
  if (error) throw new Error("Cost budget reservation unavailable");
  const result = decision(data);
  if (!result.allowed) throw new CostBudgetError(result.reason ?? "monthly_budget_exhausted");
}

/** Separate durable block; never changes a user's radar status or schedule. */
export async function recordBudgetBlock(radarId: string, runId: string, reason: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("cost_budget_blocks").upsert({ radar_id: radarId, run_id: runId, reason }, { onConflict: "radar_id", ignoreDuplicates: true });
  if (error) throw new Error("Cost budget block unavailable");
}