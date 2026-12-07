import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { monitoringEndpoint } from "@/lib/monitoring/endpoint.server";
import { observeMonitoringDatabase } from "@/lib/monitoring/database-health.server";
import { startDueRadars } from "@/lib/monitoring/scheduler.server";
import { resumeInterruptedRuns } from "@/lib/monitoring/continuation.server";
import { reapStaleRuns } from "@/lib/monitoring/reaper.server";

// Non-secret fixture used only by tests, never a configured credential.
const fixtureCredential = "monitoring-test-fixture";
const databaseFetch = vi.fn();
const recordHealth = vi.fn(async (..._args: unknown[]) => {});
vi.mock("@/lib/monitoring/operations.server", () => ({
  recordMonitoringHealth: (...args: unknown[]) => recordHealth(...args),
}));
const db = createClient<Database>("https://database.test", "test-key", {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: databaseFetch },
});
vi.mock("@/integrations/supabase/client.server", () => ({
  get supabaseAdmin() {
    return db;
  },
}));
const request = (token?: string) =>
  new Request("https://radar.test/api/public/monitoring/tick", {
    method: "POST",
    headers: token ? { "x-reap-secret": token } : {},
  });
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  databaseFetch.mockReset();
  recordHealth.mockClear();
});
beforeEach(() => {
  vi.stubEnv("LOVABLE_CRON_SECRET", "");
  vi.stubEnv("LOVABLE_CRON_SECRET_PREVIOUS", "");
});

describe("monitoring endpoints fail closed", () => {
  it.each(["tick", "reap", "resume"] as const)(
    "%s: missing server secret returns 401 and never invokes work",
    async (endpoint) => {
      vi.stubEnv("MONITORING_REAP_SECRET", "");
      const work = vi.fn(async () => Response.json({ started: 1 }));
      expect((await monitoringEndpoint(request(fixtureCredential), endpoint, work)).status).toBe(
        401,
      );
      expect(work).not.toHaveBeenCalled();
      expect(databaseFetch).not.toHaveBeenCalled();
      expect(recordHealth).not.toHaveBeenCalled();
    },
  );
  it.each([undefined, "incorrect-fixture"])(
    "missing/invalid caller credential returns 401 without database work",
    async (token) => {
      vi.stubEnv("MONITORING_REAP_SECRET", fixtureCredential);
      const work = vi.fn(async () => Response.json({ started: 1 }));
      expect((await monitoringEndpoint(request(token), "tick", work)).status).toBe(401);
      expect(work).not.toHaveBeenCalled();
    },
  );
  it("valid credential reaches work", async () => {
    vi.stubEnv("MONITORING_REAP_SECRET", fixtureCredential);
    const work = vi.fn(async () => Response.json({ started: 0 }));
    expect((await monitoringEndpoint(request(fixtureCredential), "tick", work)).status).toBe(200);
    expect(work).toHaveBeenCalledOnce();
    expect(recordHealth).toHaveBeenCalledWith(db, "tick", null);
  });
  it("managed cron credential authorizes work without an operator secret", async () => {
    vi.stubEnv("MONITORING_REAP_SECRET", "");
    vi.stubEnv("LOVABLE_CRON_SECRET", "managed-test-fixture");
    const work = vi.fn(async () => Response.json({ started: 0 }));
    const req = new Request("https://radar.test/api/public/monitoring/tick", {
      method: "POST",
      headers: { authorization: "Bearer managed-test-fixture" },
    });
    expect((await monitoringEndpoint(req, "tick", work)).status).toBe(200);
    expect(work).toHaveBeenCalledOnce();
  });
  it("invalid managed credential returns 401 without invoking work", async () => {
    vi.stubEnv("MONITORING_REAP_SECRET", "");
    vi.stubEnv("LOVABLE_CRON_SECRET", "managed-test-fixture");
    const work = vi.fn(async () => Response.json({ started: 1 }));
    const req = new Request("https://radar.test/api/public/monitoring/tick", {
      method: "POST",
      headers: { authorization: "Bearer incorrect-managed-fixture" },
    });
    expect((await monitoringEndpoint(req, "tick", work)).status).toBe(401);
    expect(work).not.toHaveBeenCalled();
    expect(databaseFetch).not.toHaveBeenCalled();
  });
  it.each([
    ["future JWT", "JWT issued at future", "jwt_issued_at_future"],
    ["auth error", "permission denied", "database_auth"],
    ["database error", "connection refused", "database"],
  ])(
    "%s yields 503 even when the engine catches the failure",
    async (_label, message, category) => {
      vi.stubEnv("MONITORING_REAP_SECRET", fixtureCredential);
      databaseFetch.mockResolvedValue(
        new Response(JSON.stringify({ message, code: "XX000" }), { status: 500 }),
      );
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const response = await monitoringEndpoint(
        request(fixtureCredential),
        "tick",
        async (client) => {
          try {
            await client.from("radars").select("id").limit(1);
          } catch {
            /* legacy catch */
          }
          return Response.json({ started: 0 });
        },
      );
      expect(response.status).toBe(503);
      expect(log).toHaveBeenCalledWith(
        JSON.stringify({ event: "monitoring_endpoint_failed", endpoint: "tick", category }),
      );
    },
  );
  it("network failure yields 503", async () => {
    vi.stubEnv("MONITORING_REAP_SECRET", fixtureCredential);
    databaseFetch.mockRejectedValue(new Error("network failed"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(
      (
        await monitoringEndpoint(request(fixtureCredential), "tick", async (client) => {
          await client.from("radars").select("id").limit(1).retry(false);
          return Response.json({ started: 0 });
        })
      ).status,
    ).toBe(503);
  });
  it("a failed work response is never recorded as a successful tick", async () => {
    vi.stubEnv("MONITORING_REAP_SECRET", fixtureCredential);
    const response = await monitoringEndpoint(
      request(fixtureCredential),
      "tick",
      async () => new Response(null, { status: 500 }),
    );
    expect(response.status).toBe(503);
    expect(recordHealth).toHaveBeenCalledWith(db, "tick", "work_failed");
    expect(recordHealth).not.toHaveBeenCalledWith(db, "tick", null);
  });
  it.each([startDueRadars, resumeInterruptedRuns, reapStaleRuns])(
    "recovery/scheduler read failures cannot return a successful empty result",
    async (work) => {
      databaseFetch.mockResolvedValue(
        new Response(JSON.stringify({ message: "JWT issued at future" }), { status: 401 }),
      );
      await expect(work(db)).rejects.toThrow();
    },
  );
  it("successful reads retain normal query chaining and data", async () => {
    databaseFetch.mockResolvedValue(
      new Response(JSON.stringify([{ id: "radar-fixture" }]), { status: 200 }),
    );
    const observed = observeMonitoringDatabase(db);
    const result = await observed.db
      .from("radars")
      .select("id")
      .eq("status", "active")
      .order("created_at")
      .limit(1);
    expect(result.data).toEqual([{ id: "radar-fixture" }]);
    expect(observed.failure()).toBeNull();
  });
});
