import { beforeEach, describe, expect, it, vi } from "vitest";
import { hasLocalAdminSession } from "@/lib/auth/local-admin";
import { hasSupabaseEnv, isEmailAllowed } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  authorizeApprovalHistoryRequest,
  checkApprovalHistoryRateLimit,
  resetApprovalHistoryRateLimit,
} from "@/lib/approval-history-access";

vi.mock("@/lib/auth/local-admin", () => ({
  hasLocalAdminSession: vi.fn(),
}));

vi.mock("@/lib/supabase/env", () => ({
  hasSupabaseEnv: vi.fn(),
  isEmailAllowed: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(),
}));

const mockedHasLocalAdminSession = vi.mocked(hasLocalAdminSession);
const mockedHasSupabaseEnv = vi.mocked(hasSupabaseEnv);
const mockedIsEmailAllowed = vi.mocked(isEmailAllowed);
const mockedCreateSupabaseServerClient = vi.mocked(
  createSupabaseServerClient,
);

describe("approval history access", () => {
  const getUser = vi.fn();
  const signOut = vi.fn();
  const rpc = vi.fn();

  beforeEach(() => {
    mockedHasLocalAdminSession.mockReset().mockReturnValue(false);
    mockedHasSupabaseEnv.mockReset().mockReturnValue(false);
    mockedIsEmailAllowed.mockReset().mockReturnValue(false);
    mockedCreateSupabaseServerClient.mockReset().mockResolvedValue({
      auth: { getUser, signOut },
      rpc,
    } as never);
    getUser.mockReset();
    signOut.mockReset().mockResolvedValue(undefined);
    rpc.mockReset();
    resetApprovalHistoryRateLimit();
  });

  it("allows a valid local-admin session without creating a Supabase client", async () => {
    mockedHasLocalAdminSession.mockReturnValueOnce(true);

    await expect(
      authorizeApprovalHistoryRequest(new Request("http://localhost/api")),
    ).resolves.toEqual({
      allowed: true,
      principal: { kind: "local-admin", id: "local-admin" },
    });
    expect(mockedCreateSupabaseServerClient).not.toHaveBeenCalled();
  });

  it("returns 401 when neither local admin nor Supabase auth is available", async () => {
    await expect(
      authorizeApprovalHistoryRequest(new Request("https://app.example/api")),
    ).resolves.toMatchObject({
      allowed: false,
      status: 401,
      code: "UNAUTHORIZED",
    });
  });

  it("allows an authenticated Supabase user whose email is allowed", async () => {
    mockedHasSupabaseEnv.mockReturnValueOnce(true);
    mockedIsEmailAllowed.mockReturnValueOnce(true);
    getUser.mockResolvedValueOnce({
      data: { user: { id: "user-123", email: "allowed@example.com" } },
    });

    await expect(
      authorizeApprovalHistoryRequest(new Request("https://app.example/api")),
    ).resolves.toEqual({
      allowed: true,
      principal: { kind: "supabase", id: "user-123" },
    });
  });

  it("returns 403 and signs out a Supabase user whose email is denied", async () => {
    mockedHasSupabaseEnv.mockReturnValueOnce(true);
    getUser.mockResolvedValueOnce({
      data: { user: { id: "user-123", email: "denied@example.com" } },
    });

    await expect(
      authorizeApprovalHistoryRequest(new Request("https://app.example/api")),
    ).resolves.toMatchObject({
      allowed: false,
      status: 403,
      code: "EMAIL_NOT_ALLOWED",
    });
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("uses an injected clock for deterministic local-admin rate limiting", async () => {
    let now = 1_000;
    const options = { now: () => now, limit: 2, windowMs: 1_000 };
    const principal = { kind: "local-admin", id: "local-admin" } as const;

    await expect(checkApprovalHistoryRateLimit(principal, options)).resolves.toEqual({
      allowed: true,
    });
    await expect(checkApprovalHistoryRateLimit(principal, options)).resolves.toEqual({
      allowed: true,
    });
    await expect(checkApprovalHistoryRateLimit(principal, options)).resolves.toEqual({
      allowed: false,
      reason: "rate_limited",
      retryAfterSeconds: 1,
    });

    now = 2_000;
    await expect(checkApprovalHistoryRateLimit(principal, options)).resolves.toEqual({
      allowed: true,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("uses the shared Supabase RPC for authenticated users", async () => {
    rpc.mockResolvedValueOnce({
      data: [{ allowed: false, retry_after_seconds: 37 }],
      error: null,
    });

    await expect(
      checkApprovalHistoryRateLimit({ kind: "supabase", id: "user-123" }),
    ).resolves.toEqual({
      allowed: false,
      reason: "rate_limited",
      retryAfterSeconds: 37,
    });
    expect(rpc).toHaveBeenCalledWith("check_approval_history_rate_limit");
  });

  it.each([
    { label: "RPC error", response: { data: null, error: { message: "down" } } },
    { label: "malformed response", response: { data: [], error: null } },
  ])("fails closed when the shared limiter returns $label", async ({ response }) => {
    rpc.mockResolvedValueOnce(response);

    await expect(
      checkApprovalHistoryRateLimit({ kind: "supabase", id: "user-123" }),
    ).resolves.toEqual({
      allowed: false,
      reason: "unavailable",
    });
  });

  it("fails closed when the shared limiter request rejects", async () => {
    rpc.mockRejectedValueOnce(new Error("database connection failed"));

    await expect(
      checkApprovalHistoryRateLimit({ kind: "supabase", id: "user-123" }),
    ).resolves.toEqual({
      allowed: false,
      reason: "unavailable",
    });
  });
});
