import { describe, expect, it, vi } from "vitest";
import { authorizeAdminRequest } from "@/lib/auth/admin-request.server";

const ADMIN_ID = "00000000-0000-4000-8000-000000000001";
const USER_ID = "00000000-0000-4000-8000-000000000002";
const token = "header.payload.signature";
const config = {
  supabaseUrl: "https://database.test",
  supabasePublishableKey: "test-key",
  allowedUserId: ADMIN_ID,
};
const request = () => new Request("https://radar.test/api/test/tool", {
  method: "POST",
  headers: { authorization: `Bearer ${token}` },
});

function clientFixture(userId: string, isAdmin: boolean) {
  const rpc = vi.fn(async () => ({ data: isAdmin, error: null }));
  const client = {
    auth: { getClaims: vi.fn(async () => ({ data: { claims: { sub: userId } }, error: null })) },
    rpc,
  };
  return { client: client as never, rpc };
}

describe("operator-only test tools", () => {
  it("rejects a missing bearer token with 401", async () => {
    const response = await authorizeAdminRequest(new Request("https://radar.test/api/test/tool"), config);
    expect(response?.status).toBe(401);
  });

  it("rejects an authenticated non-admin account with 403 before the role lookup", async () => {
    const { client, rpc } = clientFixture(USER_ID, false);
    const response = await authorizeAdminRequest(request(), config, client);
    expect(response?.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects the allowed account with 403 when it lacks the admin role", async () => {
    const { client } = clientFixture(ADMIN_ID, false);
    const response = await authorizeAdminRequest(request(), config, client);
    expect(response?.status).toBe(403);
  });

  it("allows only the configured account when its protected admin role is present", async () => {
    const { client, rpc } = clientFixture(ADMIN_ID, true);
    await expect(authorizeAdminRequest(request(), config, client)).resolves.toBeNull();
    expect(rpc).toHaveBeenCalledWith("has_role", { _user_id: ADMIN_ID, _role: "admin" });
  });

  it("fails closed when no operator account is configured", async () => {
    const { client } = clientFixture(ADMIN_ID, true);
    const response = await authorizeAdminRequest(request(), { ...config, allowedUserId: undefined }, client);
    expect(response?.status).toBe(503);
  });
});
