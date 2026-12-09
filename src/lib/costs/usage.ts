export type CostAmount = { actual_usd: number | null; estimated_usd: number | null; reserved_usd: number };

/** Match the reservation RPC: retain reservations, including unknown attempts. */
export function committedCost(row: CostAmount): number {
  return Math.max(Number(row.actual_usd ?? 0), Number(row.estimated_usd ?? 0), Number(row.reserved_usd));
}

export function budgetUsage(committedUsd: number, budgetUsd: number, warningPercent: number, stopLatchedAt: string | null, warningRecorded: boolean) {
  const percent = committedUsd / budgetUsd * 100;
  return { committedUsd, budgetUsd, percent, warningUsd: budgetUsd * warningPercent / 100,
    state: stopLatchedAt || committedUsd >= budgetUsd ? 'stopped' as const : warningRecorded || percent >= warningPercent ? 'warning' as const : 'normal' as const,
    stopLatchedAt };
}