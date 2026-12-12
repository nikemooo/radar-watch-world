/**
 * Scheduler tick — the one server-driven entry point that keeps Radar alive.
 *
 * Called by cron (every minute). One tick does three bounded things:
 *
 *   1. resumes quiet-but-resumable runs from their checkpoints (nothing paid twice),
 *   2. closes runs that can no longer be resumed, so nothing stays "running" forever,
 *   3. starts radars whose scheduled or recurring time has arrived.
 *
 * No user needs the page open for any of this.
 */
import { createFileRoute } from "@tanstack/react-router";
import { monitoringEndpoint } from "@/lib/monitoring/endpoint.server";

export const Route = createFileRoute("/api/public/monitoring/tick")({
  server: {
    handlers: {
      POST: async ({ request }) => handleTick(request),
      GET: async ({ request }) => handleTick(request),
    },
  },
});

async function handleTick(request: Request): Promise<Response> {
  return monitoringEndpoint(request, "tick", async (supabaseAdmin) => {
  const [{ resumeInterruptedRuns }, { reapStaleRuns }, { startDueRadars }] = await Promise.all([
    import("@/lib/monitoring/continuation.server"),
    import("@/lib/monitoring/reaper.server"),
    import("@/lib/monitoring/scheduler.server"),
  ]);

  // The tick does the work itself, inside this request: a slice of every
  // resumable run, bounded so the response still returns. Nothing depends on
  // background execution surviving the response.
  const { TICK_SLICE_MS } = await import("@/lib/monitoring/slice");
  const resumed = await resumeInterruptedRuns(supabaseAdmin, {
    limit: 10,
    await: true,
    sliceMs: TICK_SLICE_MS,
  });
  const reaped = await reapStaleRuns(supabaseAdmin);
  const started = await startDueRadars(supabaseAdmin, { limit: 5 });
  const { readOperationalStatus, refreshDriftWarnings } = await import("@/lib/monitoring/operations.server");
  const snapshot = await readOperationalStatus(supabaseAdmin);
  const warnings = await refreshDriftWarnings(supabaseAdmin, snapshot);

  // Push delivery is best effort and must never make the scheduler look unhealthy.
  let push: { configured: boolean; sent: number; failed: number } | { error: true } = { configured: false, sent: 0, failed: 0 };
  try {
    const { processPushOutbox } = await import("@/lib/push/outbox.server");
    // Separate client: push problems must not be counted as scheduler database failures.
    const { supabaseAdmin: pushDb } = await import("@/integrations/supabase/client.server");
    const delivered = await processPushOutbox(pushDb);
    push = { configured: delivered.configured, sent: delivered.sent, failed: delivered.failed };
  } catch {
    push = { error: true };
    console.error(JSON.stringify({ event: "push_outbox_failed" }));
  }

  // Free price watcher for the shared asset catalogue. Never affects scheduler health.
  let assets: { watched: number; priced: number; failed: number; triggers: number } | { error: true } = {
    watched: 0, priced: 0, failed: 0, triggers: 0,
  };
  try {
    const { runAssetWatcher } = await import("@/lib/assets/watcher.server");
    const { supabaseAdmin: assetDb } = await import("@/integrations/supabase/client.server");
    assets = await runAssetWatcher(assetDb);
    const { analysePendingTriggers } = await import("@/lib/assets/analysis.server");
    const { deliverAnalyses } = await import("@/lib/assets/fanout.server");
    await analysePendingTriggers(assetDb);
    await deliverAnalyses(assetDb);
    const { pollCustomFeeds } = await import("@/lib/assets/custom-feeds.server");
    const { sendWeeklySummaries } = await import("@/lib/assets/weekly.server");
    await pollCustomFeeds(assetDb);
    await sendWeeklySummaries(assetDb);
    const { recordOutcomes } = await import("@/lib/assets/outcomes.server");
    await recordOutcomes(assetDb);
  } catch {
    assets = { error: true };
    console.error(JSON.stringify({ event: "asset_watcher_failed" }));
  }

  return Response.json({
    at: new Date().toISOString(),
    push,
    assets,
    resumed: resumed.length,
    reaped: reaped.length,
    started: started.length,
    driftWarnings: warnings.length,
    runs: { resumed, reaped: reaped.map((r) => r.runId), started },
  });
  });
}
