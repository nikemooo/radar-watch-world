import { AsyncLocalStorage } from "node:async_hooks";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { reserveCost } from "./budget.server";
import { CostBudgetError } from "./budget-errors";

type CostInsert = Database["public"]["Tables"]["cost_events"]["Insert"];
type CostUpdate = Database["public"]["Tables"]["cost_events"]["Update"];
export type CostContext = { userId: string | null; radarId: string | null; runId: string | null; blockedReason?: string; journalFailed?: boolean };
const context = new AsyncLocalStorage<CostContext>();

export function withCostContext<T>(scope: CostContext, work: () => Promise<T>): Promise<T> {
  return context.run({ ...scope }, work);
}

export function setCostRunId(runId: string | null): void {
  const scope = context.getStore();
  if (scope) scope.runId = runId;
}

export function currentCostContext(): CostContext | undefined { return context.getStore(); }
export function throwIfCostBlocked(): void {
  if (context.getStore()?.journalFailed) throw new CostJournalError();
  const reason = context.getStore()?.blockedReason;
  if (reason) throw new CostBudgetError(reason);
}

export class CostJournalError extends Error {
  constructor() {
    super("Cost journal unavailable");
    this.name = "CostJournalError";
  }
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/** Only allowlisted counters are extracted; response text is never persisted. */
export function tokenUsage(payload: unknown) {
  const usage = object(object(payload)["usage"]);
  const details = object(usage["prompt_tokens_details"] ?? usage["input_tokens_details"]);
  return {
    input_tokens: count(usage["prompt_tokens"] ?? usage["input_tokens"]),
    output_tokens: count(usage["completion_tokens"] ?? usage["output_tokens"]),
    cached_input_tokens: count(details["cached_tokens"]),
  };
}

/** The URL/body are inspected transiently for fixed categories, never written. */
export function classifyCostRequest(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const host = url.hostname;
  let provider = "direct_http";
  let operation: CostInsert["operation"] = "page_read";
  let basis: CostInsert["cost_basis"] = "no_direct_fee";
  let model: string | null = null;
  let units = 1;
  let body: Record<string, unknown> = {};
  if (typeof init?.body === "string" && (host === "api.exa.ai" || host === "api.openai.com" || host === "ai.gateway.lovable.dev")) {
    try { body = object(JSON.parse(init.body)); } catch { /* no payload is logged */ }
  }
  if (host === "api.exa.ai") {
    provider = "exa";
    operation = url.pathname === "/contents" ? "contents" : "search";
    units = operation === "contents" && Array.isArray(body["urls"]) ? body["urls"].length : 1;
    // Search includes fetched text. Charge another unit for each ten results.
    if (operation === "search") {
      const results = body["numResults"];
      units = typeof results === "number" && Number.isSafeInteger(results) && results > 0
        ? Math.ceil(results / 10) : 1;
    }
    basis = "rate_estimate";
  } else if (host === "api.search.brave.com") {
    provider = "brave"; operation = "search"; basis = "rate_estimate";
  } else if (host === "html.duckduckgo.com") {
    provider = "duckduckgo"; operation = "search";
  } else if (host === "ai.gateway.lovable.dev" || host === "api.openai.com") {
    provider = host === "api.openai.com" ? "openai" : "lovable_ai";
    operation = provider === "openai" ? "search" : "analysis";
    basis = "unknown";
    const candidate = body["model"];
    model = typeof candidate === "string" && /^[a-zA-Z0-9/._:-]{1,100}$/.test(candidate) ? candidate : null;
  } else {
    const feeds: Record<string, string> = {
      "stooq.com": "stooq", "api.frankfurter.dev": "frankfurter", "api.coingecko.com": "coingecko",
      "api.binance.com": "binance", "query1.finance.yahoo.com": "yahoo", "query2.finance.yahoo.com": "yahoo",
    };
    const feed = feeds[host];
    if (feed) { provider = feed; operation = "market_quote"; }
  }
  // The database rate registry is the only authority for prices and their basis.
  return { provider, operation, model, cost_basis: basis, units };
}

/** One durable event per physical fetch, including each retry/fallback attempt.
 * Atomic budget admission precedes network traffic; unknown outcomes retain
 * their reservation instead of silently freeing potentially billed funds.
 */
export async function costFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  dependencies?: { db: SupabaseClient<Database>; fetch: typeof fetch },
): Promise<Response> {
  const metadata = classifyCostRequest(input, init);
  if (context.getStore()?.journalFailed) throw new CostJournalError();
  // Free calls may drain even after a paid denial; the sweep stays blocked.
  if (metadata.cost_basis !== "no_direct_fee") throwIfCostBlocked();
  const db = dependencies?.db ?? (await import("@/integrations/supabase/client.server")).supabaseAdmin;
  const execute = dependencies?.fetch ?? fetch;
  const attemptId = crypto.randomUUID();
  const scope = context.getStore();
  const event = {
    provider: metadata.provider, operation: metadata.operation, model: metadata.model, attempt_id: attemptId,
    user_id: scope?.userId ?? null, radar_id: scope?.radarId ?? null, run_id: scope?.runId ?? null,
  };
  try {
    await reserveCost(db, event, metadata.units);
  } catch (error) {
    if (error instanceof CostBudgetError) {
      if (scope) scope.blockedReason = error.reason;
      throw error;
    }
    if (scope) scope.journalFailed = true;
    throw new CostJournalError();
  }
  const finish = async (patch: CostUpdate) => {
    const result = await db.from("cost_events").update({ ...patch, finished_at: new Date().toISOString() }).eq("attempt_id", attemptId);
    if (result.error) {
      if (scope) scope.journalFailed = true;
      throw new CostJournalError();
    }
  };
  let response: Response;
  try {
    response = await execute(input, init);
  } catch (error) {
    await finish({ status: "unknown", cost_basis: metadata.cost_basis === "no_direct_fee" ? "no_direct_fee" : "unknown" });
    throw error;
  }
  let usage = tokenUsage(null);
  if (metadata.provider === "lovable_ai" || metadata.provider === "openai") {
    try { usage = tokenUsage(await response.clone().json()); } catch { /* malformed/missing usage is unknown, not zero */ }
  }
  const requestId = response.headers.get("x-request-id");
  await finish({
    ...usage, status: response.ok ? "succeeded" : "failed", http_status: response.status,
    provider_request_id: requestId && /^[a-zA-Z0-9_.:-]{1,200}$/.test(requestId) ? requestId : null,
  });
  return response;
}