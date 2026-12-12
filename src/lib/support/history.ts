export type ChatTurn = { role: "user" | "assistant"; text: string };

/** Keep the last turns only, trim lengths, drop anything that is not a plain turn. */
export function sanitizeHistory(input: unknown, maxTurns = 8, maxLen = 600): ChatTurn[] {
  if (!Array.isArray(input)) return [];
  const turns: ChatTurn[] = [];
  for (const t of input) {
    if (!t || typeof t !== "object") continue;
    const role = (t as { role?: unknown }).role;
    const text = (t as { text?: unknown }).text;
    if ((role !== "user" && role !== "assistant") || typeof text !== "string") continue;
    const clean = text.trim().slice(0, maxLen);
    if (clean) turns.push({ role, text: clean });
  }
  return turns.slice(-maxTurns);
}

/** Simple per-key sliding window. Best effort: each server instance counts on its own. */
export function allow(buckets: Map<string, number[]>, key: string, now: number, limit: number, windowMs: number): boolean {
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    buckets.set(key, recent);
    return false;
  }
  recent.push(now);
  buckets.set(key, recent);
  return true;
}
