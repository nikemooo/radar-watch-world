import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { runMarketCycle } from "../market/engine.server";
import { discoverImpactEvents } from "../market/events.server";
import { AiGatewayError } from "../ai/gateway.server";
import { CostBudgetError } from "../costs/budget-errors";
vi.mock("../costs/budget.server", () => ({ recordBudgetBlock: async () => {} }));

const { quotes, consensus, refine, research, chat } = vi.hoisted(() => ({
  quotes: vi.fn(),
  consensus: vi.fn(),
  refine: vi.fn(),
  research: vi.fn(),
  chat: vi.fn(),
}));
vi.mock("../market/sources.server", () => ({
  collectMarketQuotes: quotes,
  consensusFromQuotes: consensus,
  refineInstrumentSources: refine,
}));
vi.mock("../search/providers.server", () => ({ researchQueries: research }));
vi.mock("../ai/gateway.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../ai/gateway.server")>()),
  chatJson: chat,
}));
vi.mock("../monitoring/engine.server", () => ({
  beginRun: vi.fn(async () => ({ runId: "run-fixture", startedAt: "2026-12-07T00:00:00Z" })),
}));
vi.mock("../monitoring/heartbeat.server", () => ({
  startRunHeartbeat: () => ({ phase: async () => {}, stop: () => {} }),
}));
vi.mock("../monitoring/checkpoints.server", () => ({
  createCheckpointStore: () => ({
    resumedSteps: 0,
    step: async (_key: string, fn: () => Promise<unknown>) => fn(),
  }),
}));
const updates: { table: string; body: Record<string, unknown> }[] = [];
const db = createClient<Database>("https://database.test", "fixture-key", {
  auth: { persistSession: false, autoRefreshToken: false },
  global: {
    fetch: async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      if (method === "PATCH")
        updates.push({
          table: url.pathname.split("/").at(-1) ?? "",
          body: JSON.parse(String(init?.body)) as Record<string, unknown>,
        });
      return new Response(method === "GET" ? "[]" : null, { status: method === "GET" ? 200 : 204 });
    },
  },
});
const spec = {
  instrument: {
    symbol: "USD/EUR",
    name: "US dollar to euro",
    kind: "forex" as const,
    metric: "exchange_rate",
    currency: "EUR",
    unit: null,
    base_currency: "USD",
    quote_currency: "EUR",
    stooq_symbol: null,
    coingecko_id: null,
  },
  rules: [],
  impact: { topics: ["Federal Reserve"], queries: [], entities: [] },
};
const radar = {
  id: "radar-fixture",
  user_id: "user-fixture",
  config: { kind: "market_monitoring", market: spec },
  status: "active",
  frequency: "smart",
  baseline_completed: true,
  memory: { market_events_swept_at: "2026-12-06T00:00:00Z" },
  raw_request: "USD/EUR",
} as unknown as Database["public"]["Tables"]["radars"]["Row"];
beforeEach(() => {
  // Fixtures are dated 2026-12-07; pin the clock so the 7-day news window does not drift with real time.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-07T01:00:00Z"));
  updates.length = 0;
  vi.clearAllMocks();
  refine.mockImplementation(async (value) => value);
  quotes.mockResolvedValue({
    quotes: [],
    attempts: [],
    searchRequests: 0,
    searchSuccesses: 0,
    searchFailures: 0,
    costEstimate: 0,
    provider: null,
  });
  consensus.mockReturnValue({
    quotes: [{ observedAt: "2026-12-07T00:00:00Z" }],
    quote: { currency: "EUR" },
    value: 0.95,
    status: "verified",
    confidence: 0.95,
    spreadPct: 0,
  });
  research.mockResolvedValue({
    documents: [
      {
        title: "Federal Reserve cuts interest rates by 25 basis points",
        url: "https://reuters.com/fed-fixture",
        snippet: "Federal Reserve cuts rates today.",
        published_at: "2026-12-07T00:00:00Z",
      },
    ],
    requests: 1,
    failures: 0,
    configured: true,
    provider: "fixture",
    costEstimate: 0,
  });
  chat.mockRejectedValue(new AiGatewayError(402, "Not enough credits"));
});
afterEach(() => {
  vi.useRealTimers();
});
describe("partial market analysis regression", () => {
  it("budget denial is partial and never advances successful-sweep or news timestamps", async () => {
    refine.mockRejectedValue(new CostBudgetError());
    expect((await runMarketCycle(db, radar, { minCheckIntervalMinutes: 1440 })).status).toBe("partial");
    expect(updates.find((row) => row.body["status"] === "partial")?.body["failure_reason"]).toBe("monthly_budget_exhausted");
    expect(updates.some((row) => "last_successful_sweep_at" in row.body || "memory" in row.body)).toBe(false);
    expect(updates.some((row) => row.table === "radars" && row.body["active_run_id"] === null)).toBe(true);
    expect(quotes).not.toHaveBeenCalled();
  });
  it("discovery retains the AI 402 failure instead of returning a successful empty analysis", async () => {
    const result = await discoverImpactEvents({
      spec,
      sinceIso: "2026-12-06T00:00:00Z",
      known: [],
      points: [],
    });
    expect(result.analysisFailure).toBe("ai_credits_exhausted");
    expect(result.events).toEqual([]);
  });
  it("persists partial on AI 402 and never advances success or the news watermark", async () => {
    const result = await runMarketCycle(db, radar, { minCheckIntervalMinutes: 1440 });
    expect(result.status).toBe("partial");
    const run = updates.find(
      (row) => row.table === "monitor_runs" && row.body["status"] === "partial",
    );
    expect(run?.body["failure_reason"]).toBe("ai_credits_exhausted");
    const change = updates.find((row) => row.table === "radars" && "last_run_at" in row.body)?.body;
    expect(change).toBeDefined();
    expect(change).not.toHaveProperty("last_successful_sweep_at");
    expect(
      (change?.["memory"] as Record<string, unknown> | undefined)?.["market_events_swept_at"],
    ).toBe("2026-12-06T00:00:00Z");
  });
  it("first sweep with failed news analysis still completes the price baseline", async () => {
    // Regression: baseline_completed used to require news analysis to succeed, so a
    // new radar stayed in "first sweep" (which never alerts) while AI credits were out.
    const fresh = { ...radar, baseline_completed: false, memory: {} } as typeof radar;
    const result = await runMarketCycle(db, fresh, { minCheckIntervalMinutes: 1440 });
    expect(result.status).toBe("partial");
    const change = updates.find((row) => row.table === "radars" && "last_run_at" in row.body)?.body;
    expect(change?.["baseline_completed"]).toBe(true);
    expect(change).not.toHaveProperty("last_successful_sweep_at");
    const memory = change?.["memory"] as Record<string, unknown>;
    expect(memory["market_events_baseline_pending"]).toBe(true);
    expect(memory["market_events_swept_at"]).toBeUndefined();
  });
  it("keeps the news baseline pending until one news analysis succeeds", async () => {
    const pending = {
      ...radar,
      memory: {
        market_events_swept_at: "2026-12-06T00:00:00Z",
        market_events_baseline_pending: true,
      },
    } as typeof radar;
    await runMarketCycle(db, pending, { minCheckIntervalMinutes: 1440 });
    const change = updates.find((row) => row.table === "radars" && "last_run_at" in row.body)?.body;
    expect(
      (change?.["memory"] as Record<string, unknown>)["market_events_baseline_pending"],
    ).toBe(true);
  });
  it("market data failure leaves the baseline incomplete", async () => {
    consensus.mockReturnValue(null);
    const fresh = { ...radar, baseline_completed: false, memory: {} } as typeof radar;
    await runMarketCycle(db, fresh, { minCheckIntervalMinutes: 1440 });
    expect(updates.some((row) => row.body["baseline_completed"] === true)).toBe(false);
  });
  it("market data failure is partial rather than completed", async () => {
    consensus.mockReturnValue(null);
    expect((await runMarketCycle(db, radar, { minCheckIntervalMinutes: 1440 })).status).toBe(
      "partial",
    );
    expect(updates.find((row) => row.body["status"] === "partial")?.body["failure_reason"]).toBe(
      "market_data_failed",
    );
  });
  it("numeric-only USD/EUR with null impact never searches news", async () => {
    const numeric = {
      ...radar,
      config: { kind: "market_monitoring", market: { ...spec, impact: null } },
    };
    expect((await runMarketCycle(db, numeric, { minCheckIntervalMinutes: 1440 })).status).toBe(
      "ok",
    );
    expect(research).not.toHaveBeenCalled();
    expect(chat).not.toHaveBeenCalled();
  });
});
