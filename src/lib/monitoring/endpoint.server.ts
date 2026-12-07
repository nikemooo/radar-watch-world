import { createHash, timingSafeEqual } from "node:crypto";
import { observeMonitoringDatabase, type MonitoringDb } from "./database-health.server";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Authenticate before loading any database or monitoring modules. */
export async function authenticateMonitoringRequest(request: Request): Promise<Response | null> {
  const secret = process.env["MONITORING_REAP_SECRET"];
  const provided =
    request.headers.get("x-reap-secret") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  if (secret && provided && timingSafeEqual(digest(secret), digest(provided))) {
    return null;
  }
  const cronDenied = await authenticateCronRequest(request);
  return cronDenied ? new Response("Unauthorized", { status: 401 }) : null;
}

/** Never turn a failed database operation into a healthy scheduler response. */
export async function monitoringEndpoint(
  request: Request,
  endpoint: "tick" | "reap" | "resume",
  work: (db: MonitoringDb) => Promise<Response>,
): Promise<Response> {
  const denied = await authenticateMonitoringRequest(request);
  if (denied) return denied;
  let databaseFailure: (() => string | null) | undefined;
  let healthDb: MonitoringDb | undefined;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    healthDb = supabaseAdmin;
    const observed = observeMonitoringDatabase(supabaseAdmin);
    databaseFailure = observed.failure;
    const response = await work(observed.db);
    if (observed.failure()) throw new MonitoringDatabaseError("request");
    if (!response.ok) throw new Error("Monitoring response failed");
    const { recordMonitoringHealth } = await import("./operations.server");
    await recordMonitoringHealth(supabaseAdmin, endpoint, null);
    return response;
  } catch (error) {
    // Log only a fixed category/code, never provider messages, requests or credentials.
    const name = error instanceof Error ? error.name : "UnknownError";
    const category =
      databaseFailure?.() ?? (name === "MonitoringDatabaseError" ? "database" : "work_failed");
    console.error(JSON.stringify({ event: "monitoring_endpoint_failed", endpoint, category }));
    if (healthDb) {
      try {
        const { recordMonitoringHealth } = await import("./operations.server");
        await recordMonitoringHealth(healthDb, endpoint, category);
      } catch {
        console.error(JSON.stringify({ event: "monitoring_health_unavailable", endpoint }));
      }
    }
    return Response.json({ error: "Monitoring work failed", endpoint }, { status: 503 });
  }
}

export class MonitoringDatabaseError extends Error {
  constructor(operation: string) {
    super(`Monitoring database operation failed: ${operation}`);
    this.name = "MonitoringDatabaseError";
  }
}

export function requireMonitoringDbSuccess(error: unknown, operation: string): void {
  if (error) throw new MonitoringDatabaseError(operation);
}
