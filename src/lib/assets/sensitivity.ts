export type Sensitivity = "low" | "balanced" | "high";

/** Lowest analysis strength (1-5) that still becomes an alert for this setting. */
export const MIN_STRENGTH: Record<Sensitivity, number> = { low: 4, balanced: 2, high: 1 };

export function asSensitivity(value: unknown): Sensitivity {
  return value === "low" || value === "high" ? value : "balanced";
}

export function passesSensitivity(strength: number, sensitivity: Sensitivity): boolean {
  return strength >= MIN_STRENGTH[sensitivity];
}
