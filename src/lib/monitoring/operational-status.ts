/** Pure operational rules shared by the status page and existing cron. */
export const DRIFT_WARNING_MS = 12 * 60 * 60_000;

export function schedulerEarliestAt(lastRunAt: string | null, minMinutes: number): number | null {
  if (!lastRunAt || minMinutes <= 0) return null;
  const at = Date.parse(lastRunAt);
  return Number.isFinite(at) ? at + minMinutes * 60_000 : null;
}

export function effectiveDueAt(nextAt: string | null, earliestAt: number | null): number | null {
  if (!nextAt) return null;
  const at = Date.parse(nextAt);
  return Number.isFinite(at) ? Math.max(at, earliestAt ?? at) : null;
}

export function needsDriftWarning(
  dueAt: number | null,
  lastSuccessAt: string | null,
  now: number,
): boolean {
  if (dueAt === null || dueAt > now) return false;
  const success = lastSuccessAt ? Date.parse(lastSuccessAt) : NaN;
  // A daily/weekly radar is not broken just because its next run only now became due.
  const missingSince = Math.max(dueAt, Number.isFinite(success) ? success : dueAt);
  return now - missingSince >= DRIFT_WARNING_MS;
}

export function analysisFailureCode(error: unknown): string {
  if (error && typeof error === "object" && "status" in error && error.status === 402)
    return "ai_credits_exhausted";
  return "analysis_failed";
}

export function terminalSweepState(status: string): "running" | "completed" | "partial" | "failed" {
  if (status === "running") return "running";
  if (status === "partial") return "partial";
  return status === "completed" || status === "ok" ? "completed" : "failed";
}
