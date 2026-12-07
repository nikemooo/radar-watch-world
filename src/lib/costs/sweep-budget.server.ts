import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { RunOptions, RunResult } from "../monitoring/engine.server";
import { CostBudgetError } from "./budget-errors";
import { recordBudgetBlock } from "./budget.server";
import { currentCostContext, throwIfCostBlocked, withCostContext } from "./journal.server";

type Db = SupabaseClient<Database>;
type Radar = Database["public"]["Tables"]["radars"]["Row"];

export async function finishBudgetBlockedRun(db: Db, radarId: string, runId: string, reason: string): Promise<void> {
  await recordBudgetBlock(radarId, runId, reason);
  const finished = new Date().toISOString();
  const { error } = await db.from("monitor_runs").update({ status: "partial", failure_reason: reason,
    termination_reason: "cost_budget_stopped", current_phase: "completed", finished_at: finished,
    worker_finished_at: finished, error: reason === "monthly_budget_exhausted" ? "Månadsbudgeten är slut" : "Kostnaden kunde inte verifieras",
  }).eq("id", runId);
  if (error) throw new Error("Cost budget partial status unavailable");
  const released = await db.from("radars").update({ active_run_id: null }).eq("id", radarId).eq("active_run_id", runId);
  if (released.error) throw new Error("Cost budget lock release unavailable");
}

export function guardCostSweep(db: Db, radar: Radar, options: RunOptions, work: () => Promise<RunResult>): Promise<RunResult> {
  return withCostContext({ userId: radar.user_id, radarId: radar.id, runId: options.runId ?? null }, async () => {
    try {
      const result = await work();
      throwIfCostBlocked();
      return result;
    } catch (error) {
      const scope = currentCostContext();
      const reason = error instanceof CostBudgetError ? error.reason : scope?.blockedReason;
      if (!reason || !scope?.runId) throw error;
      await finishBudgetBlockedRun(db, radar.id, scope.runId, reason);
      return { status: "partial", runType: radar.baseline_completed ? "incremental" : "baseline",
        message: reason === "monthly_budget_exhausted" ? "Månadsbudgeten är slut. Ingen automatisk återstart." : "Kostnaden kunde inte verifieras. Svepet stoppades.",
        itemsFound: 0, newItems: 0, alertsCreated: 0, provider: null };
    }
  });
}