import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { costFetch, CostJournalError, tokenUsage, withCostContext } from "../costs/journal.server";
import { chatJson } from "../ai/gateway.server";
import { yahooQuote } from "../market/yahoo.server";

type Row = Database["public"]["Tables"]["cost_events"]["Insert"];
const rows: Row[] = [];
const writes: unknown[] = [];
let rejectWrites = false;
const databaseFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = input instanceof Request ? input : new Request(input, init);
  const body: unknown = await request.json();
  writes.push(body);
  if (rejectWrites) return Response.json({ message: "fixture failure", code: "42501" }, { status: 403 });
  if (request.method === "POST" && new URL(request.url).pathname.endsWith("reserve_cost_event")) {
    const args = body as { p_event: Row; p_units: number };
    const event = args.p_event;
    const noFee = event.provider === "yahoo";
    const amount = noFee ? 0 : event.provider === "lovable_ai" ? 0.10 : event.operation === "contents" ? 0.002 * args.p_units : 0.03 * args.p_units;
    rows.push({ ...event, status: "reserved", request_count: 1, actual_usd: null, reserved_usd: amount,
      estimated_usd: amount, cost_basis: noFee ? "no_direct_fee" : "rate_estimate" });
    return Response.json({ allowed: true });
  }
  if (request.method === "PATCH") {
    const id = new URL(request.url).searchParams.get("attempt_id")?.replace(/^eq\./, "");
    const row = rows.find((item) => item.attempt_id === id);
    if (row) Object.assign(row, body);
  }
  return new Response(null, { status: 204 });
});
const db = createClient<Database>("https://database.test", "fixture-publishable", {
  auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: databaseFetch },
});
vi.mock("@/integrations/supabase/client.server", () => ({ get supabaseAdmin() { return db; } }));
beforeEach(() => { rows.length = 0; writes.length = 0; rejectWrites = false; databaseFetch.mockClear(); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("physical cost journal", () => {
  it("saves AI response tokens and sweep identity without prompts, content or credentials", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "fixture-key-not-a-secret");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      choices: [{ message: { content: '{"ok":true}' } }],
      usage: { prompt_tokens: 120, completion_tokens: 30, prompt_tokens_details: { cached_tokens: 40 } },
    })));
    const result = await withCostContext({ userId: "user-A", radarId: "radar-A", runId: "run-A" }, () => chatJson<{ ok: boolean }>({
      system: "private-system-fixture", user: "private-prompt-fixture", schemaName: "fixture", schema: {},
    }));
    expect(result.ok).toBe(true);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ input_tokens: 120, output_tokens: 30, cached_input_tokens: 40,
      user_id: "user-A", radar_id: "radar-A", run_id: "run-A", status: "succeeded",
      estimated_usd: 0.10, cost_basis: "rate_estimate", reserved_usd: 0.10 });
    const journal = JSON.stringify(writes);
    expect(journal).not.toContain("private-system-fixture");
    expect(journal).not.toContain("private-prompt-fixture");
    expect(journal).not.toContain("fixture-key-not-a-secret");
    expect(journal).not.toContain('"choices"');
  });

  it("counts every physical attempt without persisting the search text", async () => {
    const provider = vi.fn(async () => new Response("", { status: 503 }));
    for (let i = 0; i < 3; i++) await costFetch("https://api.exa.ai/search", { body: JSON.stringify({ query: "private-query-fixture", numResults: 8 }) }, { db, fetch: provider });
    expect(provider).toHaveBeenCalledTimes(3);
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map((row) => row.attempt_id)).size).toBe(3);
    expect(rows.reduce((sum, row) => sum + (row.reserved_usd ?? 0), 0)).toBeCloseTo(0.09);
    expect(JSON.stringify(writes)).not.toContain("private-query-fixture");
  });

  it("logs the real market-source path and leaves its response readable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ chart: { result: [{
      meta: { regularMarketPrice: 1.08, regularMarketTime: 1796688000, currency: "USD" },
    }] } })));
    const result = await withCostContext({ userId: "internal-test", radarId: "fx-radar", runId: "fx-run" }, () => yahooQuote("EURUSD=X"));
    expect(result?.value).toBe(1.08);
    expect(rows[0]).toMatchObject({ provider: "yahoo", operation: "market_quote", user_id: "internal-test",
      run_id: "fx-run", estimated_usd: 0, cost_basis: "no_direct_fee", status: "succeeded" });
  });

  it("keeps parallel sweep identities isolated", async () => {
    const provider = vi.fn(async () => new Response("ok"));
    await Promise.all(["A", "B"].map((id) => withCostContext({ userId: id, radarId: id, runId: id }, async () => {
      await Promise.resolve();
      await costFetch("https://api.exa.ai/search", {}, { db, fetch: provider });
    })));
    expect(rows.map((row) => [row.user_id, row.radar_id, row.run_id]).sort()).toEqual([["A", "A", "A"], ["B", "B", "B"]]);
  });

  it("does not send an unjournalled provider request when storage fails", async () => {
    rejectWrites = true;
    const provider = vi.fn(async () => new Response("ok"));
    await expect(costFetch("https://api.exa.ai/search", {}, { db, fetch: provider })).rejects.toBeInstanceOf(CostJournalError);
    expect(provider).not.toHaveBeenCalled();
  });

  it("retains an unknown outcome after a transport failure rather than claiming zero cost", async () => {
    const provider = vi.fn(async (): Promise<Response> => { throw new Error("fixture connection failure"); });
    await expect(costFetch("https://api.exa.ai/search", {}, { db, fetch: provider })).rejects.toThrow("fixture connection failure");
    expect(rows[0]).toMatchObject({ status: "unknown", cost_basis: "unknown", actual_usd: null });
  });

  it("records one batch request with the content-unit estimate", async () => {
    const provider = vi.fn(async () => Response.json({ results: [] }));
    await costFetch("https://api.exa.ai/contents", { body: JSON.stringify({ urls: ["https://private.test/a", "https://private.test/b"] }) }, { db, fetch: provider });
    expect(rows[0]).toMatchObject({ operation: "contents", request_count: 1, reserved_usd: 0.004, cost_basis: "rate_estimate" });
    expect(JSON.stringify(writes)).not.toContain("private.test");
  });

  it("missing token usage is unknown; reported zero remains zero", () => {
    expect(tokenUsage({})).toEqual({ input_tokens: null, output_tokens: null, cached_input_tokens: null });
    expect(tokenUsage({ usage: { input_tokens: 0, output_tokens: 7, input_tokens_details: { cached_tokens: 0 } } }))
      .toEqual({ input_tokens: 0, output_tokens: 7, cached_input_tokens: 0 });
  });
  it("a free-feed transport failure does not invent an unknown paid liability", async () => {
    const provider = vi.fn(async (): Promise<Response> => { throw new Error("fixture connection failure"); });
    await expect(costFetch("https://query1.finance.yahoo.com/v8/finance/chart/EURUSD=X", {}, { db, fetch: provider })).rejects.toThrow();
    expect(rows[0]).toMatchObject({ status: "unknown", cost_basis: "no_direct_fee", reserved_usd: 0, estimated_usd: 0 });
  });
});