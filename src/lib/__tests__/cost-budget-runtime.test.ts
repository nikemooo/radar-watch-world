import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { costFetch } from "../costs/journal.server";
import { CostBudgetError } from "../costs/budget-errors";
import { guardCostSweep } from "../costs/sweep-budget.server";
import { beginRun } from "../monitoring/engine.server";
import { searchWithFailover, ProviderCooldowns } from "../search/provider-failover";

const writes: { table: string; body: Record<string, unknown> }[] = [];
let allowed = false;
let reason = "monthly_budget_exhausted";
let reservationError = false;
const databaseFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = input instanceof Request ? input : new Request(input, init);
  const table = new URL(request.url).pathname.split("/").at(-1) ?? "";
  const body = await request.json() as Record<string, unknown>;
  writes.push({ table, body });
  if (reservationError && table === "reserve_cost_event") return Response.json({ message: "fixture failure", code: "42501" }, { status: 403 });
  if (table === "reserve_cost_event" || table === "check_cost_budget") return Response.json({ allowed, reason });
  return new Response(null, { status: 204 });
});
const db = createClient<Database>("https://database.test", "fixture", {
  auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: databaseFetch },
});
vi.mock("@/integrations/supabase/client.server", () => ({ get supabaseAdmin() { return db; } }));
const radar = { id: "radar-fixture", user_id: "internal-test", baseline_completed: true } as Database["public"]["Tables"]["radars"]["Row"];
beforeEach(() => { writes.length = 0; allowed = false; reason = "monthly_budget_exhausted"; reservationError = false; databaseFetch.mockClear(); });
afterEach(() => vi.unstubAllGlobals());

describe("budget admission on real code paths", () => {
  it("a swallowed reservation storage error cannot turn into a healthy sweep", async () => {
    reservationError = true;
    const provider = vi.fn(async () => new Response("ok"));
    await expect(guardCostSweep(db, radar, { runId: "run-fixture" }, async () => {
      try { await costFetch("https://api.exa.ai/search", {}, { db, fetch: provider }); } catch { /* existing helper */ }
      return { status: "ok", runType: "incremental", itemsFound: 0, newItems: 0, alertsCreated: 0, provider: null };
    })).rejects.toMatchObject({ name: "CostJournalError" });
    expect(provider).not.toHaveBeenCalled();
    expect(writes.some((row) => row.table === "monitor_runs")).toBe(false);
  });
  it("denies a new sweep before reaping, locking or creating a run", async () => {
    await expect(beginRun(db, radar)).rejects.toBeInstanceOf(CostBudgetError);
    expect(writes.map((row) => row.table)).toEqual(["check_cost_budget"]);
  });
  it("includes the internal test account and market data; no request is sent after denial", async () => {
    const provider = vi.fn(async () => new Response("ok"));
    const result = await guardCostSweep(db, radar, { runId: "run-fixture" }, async () => {
      try { await costFetch("https://query1.finance.yahoo.com/v8/finance/chart/EURUSD=X", {}, { db, fetch: provider }); } catch { /* existing helper swallows failure */ }
      return { status: "ok", runType: "incremental", itemsFound: 0, newItems: 0, alertsCreated: 0, provider: null };
    });
    expect(result.status).toBe("partial");
    expect(provider).not.toHaveBeenCalled();
    expect(writes.find((row) => row.table === "monitor_runs")?.body).toMatchObject({ status: "partial", failure_reason: "monthly_budget_exhausted" });
    expect(writes.filter((row) => row.table === "radars").map((row) => row.body)).toEqual([{ active_run_id: null }]);
    expect(writes.some((row) => row.table === "findings" || row.table === "market_events")).toBe(false);
  });
  it("does not retry or switch provider after budget policy denial", async () => {
    const fallback = vi.fn(async () => []);
    await expect(searchWithFailover({ query: "fixture", limit: 1, cooldowns: new ProviderCooldowns(), log: () => {}, providers: [
      { id: "exa", isConfigured: () => true, costPerRequest: 0.005, search: async () => { throw new CostBudgetError(); } },
      { id: "fallback", isConfigured: () => true, costPerRequest: 0, search: fallback },
    ] })).rejects.toBeInstanceOf(CostBudgetError);
    expect(fallback).not.toHaveBeenCalled();
  });
  it("blocks unverified prices instead of inventing a zero-dollar AI cost", async () => {
    reason = "cost_rate_missing";
    const provider = vi.fn(async () => Response.json({}));
    await expect(costFetch("https://ai.gateway.lovable.dev/v1/chat/completions", {}, { db, fetch: provider })).rejects.toMatchObject({ reason: "cost_rate_missing" });
    expect(provider).not.toHaveBeenCalled();
  });
  it("lets an already-admitted request finish without a second budget check or cancellation", async () => {
    allowed = true;
    const provider = vi.fn(async () => { allowed = false; return Response.json({ value: 1.08 }); });
    const response = await costFetch("https://query1.finance.yahoo.com/v8/finance/chart/EURUSD=X", {}, { db, fetch: provider });
    expect(await response.json()).toEqual({ value: 1.08 });
    expect(writes.filter((row) => row.table === "reserve_cost_event")).toHaveLength(1);
    expect(writes.find((row) => row.table === "cost_events")?.body["status"]).toBe("succeeded");
  });
});