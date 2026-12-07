/**
 * Server-driven scheduler.
 *
 * Scheduling must never depend on somebody having the app open. A cron tick
 * calls this module, which:
 *
 *   1. reads a bounded batch of radars whose next run is due,
 *   2. atomically claims each one by moving `next_run_at` forward
 *      (compare-and-swap, so two overlapping ticks can never start the same
 *      radar twice),
 *   3. starts the sweep, which itself is checkpointed and resumable.
 *
 * Nothing here knows anything about a specific radar or category.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { computeNextRunAt, isDue, type SchedulableRadar } from "./schedule";
import { requireMonitoringDbSuccess } from "./endpoint.server";
import { schedulerEarliestAt } from "./operational-status";
import { checkBudgetStart } from "../costs/budget.server";
import { CostBudgetError } from "../costs/budget-errors";

type Db = SupabaseClient<Database>;
type RadarRow = Database["public"]["Tables"]["radars"]["Row"];

export type StartedRadar = { radarId: string; runId: string | null; nextRunAt: string | null };

/** Max radars a single tick may start — bounds the work per invocation. */
const DEFAULT_BATCH = 5;

export async function startDueRadars(
  db: Db,
  options: { limit?: number; now?: number } = {},
): Promise<StartedRadar[]> {
  const now = options.now ?? Date.now();
  const nowIso = new Date(now).toISOString();
  const limit = options.limit ?? DEFAULT_BATCH;

  const { data, error } = await db
    .from("radars")
    .select("*")
    .eq("status", "active")
    .is("active_run_id", null)
    .not("next_run_at", "is", null)
    .lte("next_run_at", nowIso)
    .order("next_run_at", { ascending: true })
    .limit(limit);

  requireMonitoringDbSuccess(error, "scheduler.read_due_radars");

  const started: StartedRadar[] = [];
  const { effectiveRunLimits, getEntitlements, logInternalExemption, pauseRadarsBeyondLimit } =
    await import("../billing/entitlements.server");
  const pausedThisTick = new Set<string>();
  for (const radar of (data ?? []) as RadarRow[]) {
    if (!isDue(radar as unknown as SchedulableRadar, now)) continue;
    if (!radar.next_run_at) continue;
    if (!(await checkBudgetStart(radar.id)).allowed) continue;

    const entitlements = await getEntitlements(db, radar.user_id);
    logInternalExemption(entitlements, "scheduled_sweep", radar.id);
    for (const pausedId of await pauseRadarsBeyondLimit(db, radar.user_id, entitlements)) {
      pausedThisTick.add(pausedId);
    }
    if (pausedThisTick.has(radar.id)) continue;
    const limits = effectiveRunLimits(entitlements);
    const earliestAt = schedulerEarliestAt(radar.last_run_at, limits.minCheckIntervalMinutes);
    if (earliestAt !== null && earliestAt > now) {
      const deferredAt = new Date(
        Math.max(Date.parse(radar.next_run_at), earliestAt),
      ).toISOString();
      const { error: deferError } = await db
        .from("radars")
        .update({ next_run_at: deferredAt })
        .eq("id", radar.id)
        .eq("next_run_at", radar.next_run_at)
        .is("active_run_id", null);
      requireMonitoringDbSuccess(deferError, "scheduler.enforce_plan_interval");
      continue;
    }

    // Claim: push next_run_at forward BEFORE starting. Conditional on the
    // value we read, so a concurrent tick loses the race and does nothing.
    const nextRunAt = computeNextRunAt(
      radar.frequency,
      new Date(now),
      radar.status,
      limits.minCheckIntervalMinutes,
    );
    const { data: claimed, error: claimError } = await db
      .from("radars")
      .update({ next_run_at: nextRunAt, scheduled_start_at: null })
      .eq("id", radar.id)
      .eq("next_run_at", radar.next_run_at)
      .is("active_run_id", null)
      .select("id");
    requireMonitoringDbSuccess(claimError, "scheduler.claim_radar");
    if (!claimed?.length) continue;

    try {
      const { startRadarSweep } = await import("./sweep.server");
      // The tick must not wait for the sweep: the run is claimed and
      // checkpointed, so later ticks can carry it forward.
      const start = await startRadarSweep(db, radar, {
        ...limits,
        inlineWaitMs: 1_000,
        propagateFailure: true,
      });
      started.push({ radarId: radar.id, runId: start.runId, nextRunAt });
      console.info(`[radar:scheduler] started radar ${radar.id} (run ${start.runId ?? "?"})`);
    } catch (err) {
      if (err instanceof CostBudgetError) continue;
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[radar:scheduler] radar ${radar.id} could not be started — ${message}`);
      throw err;
    }
  }
  return started;
}
