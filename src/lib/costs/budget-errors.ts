export class CostBudgetError extends Error {
  constructor(public readonly reason: string = "monthly_budget_exhausted") {
    super(reason === "monthly_budget_exhausted" ? "Månadsbudgeten är slut. Ingen automatisk återstart." : "Kostnaden kan inte verifieras. Anropet stoppades.");
    this.name = "CostBudgetError";
  }
}

export function isCostPolicyError(error: unknown): boolean {
  return error instanceof Error && (error.name === "CostBudgetError" || error.name === "CostJournalError");
}