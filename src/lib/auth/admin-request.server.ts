import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type UserClient = SupabaseClient<Database>;

export interface AdminRequestConfig {
  supabaseUrl: string | undefined;
  supabasePublishableKey: string | undefined;
  allowedUserId: string | undefined;
}

function isOpaqueSupabaseKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

function userFetch(supabaseKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    if (isOpaqueSupabaseKey(supabaseKey) && headers.get("Authorization") === `Bearer ${supabaseKey}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

/**
 * Server-side gate for operator-only HTTP tools. The caller must both be the
 * explicitly configured account and hold the protected admin role. Neither
 * client storage nor user-editable profile metadata participates.
 */
export async function authorizeAdminRequest(
  request: Request,
  config: AdminRequestConfig,
  client?: UserClient,
): Promise<Response | null> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token || token.split(".").length !== 3) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!config.allowedUserId || !config.supabaseUrl || !config.supabasePublishableKey) {
    return Response.json({ ok: false, error: "Admin access is not configured" }, { status: 503 });
  }

  const supabase = client ?? createClient<Database>(config.supabaseUrl, config.supabasePublishableKey, {
    global: {
      fetch: userFetch(config.supabasePublishableKey),
      headers: { Authorization: `Bearer ${token}` },
    },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getClaims(token);
  const userId = data?.claims?.sub;
  if (error || !userId) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  if (userId !== config.allowedUserId) {
    return Response.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  const { data: isAdmin, error: roleError } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });
  if (roleError || !isAdmin) {
    return Response.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }
  return null;
}
