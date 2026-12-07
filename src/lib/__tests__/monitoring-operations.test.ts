import { describe, it, expect, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { operatorAccess } from "../monitoring/operations.functions";
import {
  recordMonitoringHealth,
  refreshDriftWarnings,
  readOperationalStatus,
} from "../monitoring/operations.server";
vi.mock("@tanstack/react-start", () => {
  const builder = { middleware: () => builder, handler: (fn: unknown) => fn };
  return { createServerFn: () => builder };
});
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
function client(fetcher: typeof fetch) {
  return createClient<Database>("https://database.test", "test-fixture", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetcher },
  });
}
describe("restricted operational journal", () => {
  it("failed retries cannot hide a 12-hour outage by moving next_run_at forward", async () => {
    const radar = { id:"radar-fixture",name:"Fixture",user_id:"ordinary-user",status:"active",frequency:"smart",next_run_at:"2026-12-09T11:00:00Z",last_run_at:"2026-12-08T11:00:00Z",last_successful_sweep_at:"2026-12-06T00:00:00Z",active_run_id:null };
    const db = client(async input => {
      const url = new URL(String(input));
      const table = url.pathname.split('/').at(-1);
      let body:unknown = [];
      if (table === 'radars') body = url.searchParams.get('select') === 'id' ? [] : [radar];
      if (table === 'plans') body = url.searchParams.get('select') === '*' ? [{key:'free',name:'Free',max_radars:2,min_check_interval_minutes:1440,max_alerts_per_month:null,max_detail_fetches:25}] : {min_check_interval_minutes:1440};
      if (table === 'profiles') body = {plan_key:'free',is_internal:false};
      if (table === 'subscriptions') body = null;
      return new Response(JSON.stringify(body),{status:200});
    });
    const snapshot = await readOperationalStatus(db,Date.parse('2026-12-08T12:00:00Z'));
    expect(snapshot.overdueCount).toBe(1);
    expect(snapshot.radars[0]?.warning).toBe(true);
    expect(snapshot.schedulerVerification.freeMinIntervalMinutes).toBe(1440);
  });
  it("ordinary signed-in account has no operations access", async () => {
    const db = client(async () => new Response("null", { status: 200 }));
    expect(await operatorAccess(db, "ordinary-user")).toBe(false);
  });
  it("only the stored operator account has access", async () => {
    const db = client(
      async () =>
        new Response(JSON.stringify({ user_id: "b13133ff-d604-487b-9d0f-6d2ee9fde436" }), {
          status: 200,
        }),
    );
    expect(await operatorAccess(db, "b13133ff-d604-487b-9d0f-6d2ee9fde436")).toBe(true);
    expect(await operatorAccess(db, "another-user")).toBe(false);
  });
  it("access lookup failures deny access rather than granting it", async () => {
    const db = client(
      async () => new Response(JSON.stringify({ message: "permission denied" }), { status: 403 }),
    );
    await expect(operatorAccess(db, "ordinary-user")).rejects.toThrow();
  });
  it("tick success persists its actual successful timestamp", async () => {
    const writes: Record<string, unknown>[] = [];
    const db = client(async (_input, init) => {
      writes.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(null, { status: 204 });
    });
    await recordMonitoringHealth(db, "tick", null);
    expect(writes[0]?.["endpoint"]).toBe("tick");
    expect(Date.parse(String(writes[0]?.["last_success_at"]))).not.toBeNaN();
    expect(writes[0]).not.toHaveProperty("last_error_at");
  });
  it("a 12-hour warning is persisted only once and never changes a radar", async () => {
    const writes: { url: string; body: Record<string, unknown> }[] = [];
    let open = false;
    const db = client(async (input, init) => {
      const url = String(input);
      if (init?.method === "GET")
        return new Response(open ? JSON.stringify([{ radar_id: "radar-fixture" }]) : "[]", {
          status: 200,
        });
      writes.push({ url, body: JSON.parse(String(init?.body)) as Record<string, unknown> });
      open = true;
      return new Response(null, { status: 204 });
    });
    const snapshot = {
      at: "2026-12-07T12:00:00Z",
      radars: [{ id: "radar-fixture", warning: true, lastSuccessAt: null }],
    } as Awaited<ReturnType<typeof readOperationalStatus>>;
    await refreshDriftWarnings(db, snapshot);
    await refreshDriftWarnings(db, snapshot);
    expect(writes).toHaveLength(1);
    expect(writes[0]?.url).toContain("/monitoring_warnings");
    expect(writes[0]?.body["reason"]).toBe("no_success_12h");
  });
  it("recovery resolves a warning but retains the warning row", async () => {
    const writes: { method: string | undefined; body: Record<string, unknown> }[] = [];
    const db = client(async (_input, init) => {
      if (init?.method === "GET")
        return new Response(JSON.stringify([{ radar_id: "radar-fixture" }]), { status: 200 });
      writes.push({
        method: init?.method,
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return new Response(null, { status: 204 });
    });
    const snapshot = { at: "2026-12-07T13:00:00Z", radars: [] } as unknown as Awaited<
      ReturnType<typeof readOperationalStatus>
    >;
    await refreshDriftWarnings(db, snapshot);
    expect(writes[0]?.method).toBe("PATCH");
    expect(writes[0]?.body["resolved_at"]).toBe(snapshot.at);
  });
});
