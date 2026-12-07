import { AsyncLocalStorage } from "node:async_hooks";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type CostInsert = Database["public"]["Tables"]["cost_events"]["Insert"];
type CostUpdate = Database["public"]["Tables"]["cost_events"]["Update"];
export type CostContext = { userId: string | null; radarId: string | null; runId: string | null };
const context = new AsyncLocalStorage<CostContext>();

export function withCostContext<T>(scope: CostContext, work: () => Promise<T>): Promise<T> {
  return context.run({ ...scope }, work);
}

export function setCostRunId(runId: string | null): void {
  const scope = context.getStore();
  if (scope) scope.runId = runId;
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
function classify(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const host = url.hostname;
  let provider = "direct_http";
  let operation: CostInsert["operation"] = "page_read";
  let estimated: number | null = 0;
  let basis: CostInsert["cost_basis"] = "no_direct_fee";
  let model: string | null = null;
  let searchCount: number | null = null;
  let rateVersion: string | null = null;
  let body: Record<string, unknown> = {};
  if (typeof init?.body === "string" && (host === "api.exa.ai" || host === "api.openai.com" || host === "ai.gateway.lovable.dev")) {
    try { body = object(JSON.parse(init.body)); } catch { /* no payload is logged */ }
  }
  if (host === "api.exa.ai") {
    provider = "exa";
    operation = url.pathname === "/contents" ? "contents" : "search";
    const units = operation === "contents" && Array.isArray(body["urls"]) ? body["urls"].length : 1;
    estimated = operation === "contents" ? units * 0.001 : 0.005;
    searchCount = operation === "search" ? 1 : null;
    basis = "rate_estimate";
    rateVersion = "legacy-exa-schablon-v1-unverified";
  } else if (host === "api.search.brave.com") {
    provider = "brave"; operation = "search"; estimated = 0.003;
    searchCount = 1; basis = "rate_estimate"; rateVersion = "legacy-brave-schablon-v1-unverified";
  } else if (host === "html.duckduckgo.com") {
    provider = "duckduckgo"; operation = "search"; searchCount = 1;
  } else if (host === "ai.gateway.lovable.dev" || host === "api.openai.com") {
    provider = host === "api.openai.com" ? "openai" : "lovable_ai";
    operation = provider === "openai" ? "search" : "analysis";
    estimated = null; basis = "unknown";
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
  return { provider, operation, model, estimated_usd: estimated, cost_basis: basis, search_count: searchCount, rate_version: rateVersion };
}

/** One durable event per physical fetch, including each retry/fallback attempt.
 * No budget reservations or enforcement in substep 1. A failed initial write
 * prevents unjournalled spending; a transport failure remains financially unknown.
 */
export async function costFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  dependencies?: { db: SupabaseClient<Database>; fetch: typeof fetch },
): Promise<Response> {
  const db = dependencies?.db ?? (await import("@/integrations/supabase/client.server")).supabaseAdmin;
  const execute = dependencies?.fetch ?? fetch;
  const attemptId = crypto.randomUUID();
  const scope = context.getStore();
  const metadata = classify(input, init);
  const started = new Date();
  const event: CostInsert = {
    ...metadata, attempt_id: attemptId, operation_key: metadata.operation,
    user_id: scope?.userId ?? null, radar_id: scope?.radarId ?? null, run_id: scope?.runId ?? null,
    started_at: started.toISOString(), billing_month: `${started.toISOString().slice(0, 7)}-01`,
    status: "started", reserved_usd: 0, actual_usd: null, request_count: 1,
  };
  const { error } = await db.from("cost_events").insert(event);
  if (error) throw new CostJournalError();
  const finish = async (patch: CostUpdate) => {
    const result = await db.from("cost_events").update({ ...patch, finished_at: new Date().toISOString() }).eq("attempt_id", attemptId);
    if (result.error) throw new CostJournalError();
  };
  let response: Response;
  try {
    response = await execute(input, init);
  } catch (error) {
    await finish({ status: "unknown", cost_basis: "unknown" });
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