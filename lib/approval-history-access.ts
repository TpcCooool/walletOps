/**
 * 授权历史扫描的访问控制与限流模块 — 鉴权 + 双通道配额
 * Approval History Access Control & Rate Limiting — Authentication plus dual-backend quota
 *
 * 该模块为 L2 历史发现接口（用户显式触发、成本较高的扫描）提供两道服务端保护：
 * This module provides two server-side protections for the L2 historical discovery endpoint
 * (an explicit, comparatively expensive scan):
 *
 *  1. 鉴权：本地管理员会话优先；否则要求 Supabase 登录且邮箱在白名单内，
 *     邮箱不合规时主动登出并返回 403。
 *     Authentication: local admin sessions take precedence; otherwise a Supabase session with a
 *     whitelisted email is required, and non-whitelisted emails are signed out with 403.
 *  2. 限流：Supabase 用户走数据库 RPC check_approval_history_rate_limit（配额跨实例共享）；
 *     本地管理员走进程内固定窗口计数器（默认 2 次 / 60 秒）。
 *     Rate limiting: Supabase users go through the database RPC check_approval_history_rate_limit
 *     (quota shared across instances); local admins use an in-process fixed-window counter
 *     (2 per 60s by default).
 *
 * 失败语义：RPC 报错、返回行结构非法、或 retry_after_seconds 缺失时，一律返回
 * { allowed: false, reason: "unavailable" }——配额不可信时宁可拒绝，不放行请求。
 * Failure semantics: RPC errors, malformed rows, or a missing retry_after_seconds all resolve to
 * { allowed: false, reason: "unavailable" } — when the quota cannot be trusted the request is
 * rejected rather than allowed through.
 *
 * 注意：进程内计数器仅存活于单个实例，且只服务本地管理员通道，不构成生产级限流。
 * Note: the in-process counter lives only for the lifetime of a single instance and backs the local
 * admin channel alone; it is not a production-grade rate limiter.
 */

import { hasLocalAdminSession } from "@/lib/auth/local-admin";
import { hasSupabaseEnv, isEmailAllowed } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ApprovalHistoryPrincipal =
  | { kind: "local-admin"; id: "local-admin" }
  | { kind: "supabase"; id: string };

export type ApprovalHistoryAccessResult =
  | { allowed: true; principal: ApprovalHistoryPrincipal }
  | {
      allowed: false;
      status: 401 | 403;
      code: "UNAUTHORIZED" | "EMAIL_NOT_ALLOWED";
      message: string;
    };

export async function authorizeApprovalHistoryRequest(
  request: Request,
): Promise<ApprovalHistoryAccessResult> {
  if (hasLocalAdminSession(request)) {
    return {
      allowed: true,
      principal: { kind: "local-admin", id: "local-admin" },
    };
  }

  if (!hasSupabaseEnv()) {
    return {
      allowed: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Authentication required for approval history scans.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      allowed: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Authentication required for approval history scans.",
    };
  }

  if (!user.email || !isEmailAllowed(user.email)) {
    await supabase.auth.signOut();
    return {
      allowed: false,
      status: 403,
      code: "EMAIL_NOT_ALLOWED",
      message: "This email is not allowed to run approval history scans.",
    };
  }

  return {
    allowed: true,
    principal: { kind: "supabase", id: user.id },
  };
}

type RateLimitBucket = {
  windowStart: number;
  count: number;
};

export type ApprovalHistoryRateLimitOptions = {
  now?: () => number;
  limit?: number;
  windowMs?: number;
};

export type ApprovalHistoryRateLimitResult =
  | { allowed: true }
  | {
      allowed: false;
      reason: "rate_limited";
      retryAfterSeconds: number;
    }
  | { allowed: false; reason: "unavailable" };

const DEFAULT_HISTORY_RATE_LIMIT = 2;
const DEFAULT_HISTORY_RATE_LIMIT_WINDOW_MS = 60_000;
const rateLimitBuckets = new Map<string, RateLimitBucket>();

export async function checkApprovalHistoryRateLimit(
  principal: ApprovalHistoryPrincipal,
  options: ApprovalHistoryRateLimitOptions = {},
): Promise<ApprovalHistoryRateLimitResult> {
  if (principal.kind === "supabase") {
    try {
      const supabase = await createSupabaseServerClient();
      const { data, error } = await supabase.rpc(
        "check_approval_history_rate_limit",
      );
      const row = Array.isArray(data) ? data[0] : data;

      if (
        error ||
        !isRateLimitRpcRow(row) ||
        (!row.allowed && !isPositiveInteger(row.retry_after_seconds))
      ) {
        return { allowed: false, reason: "unavailable" };
      }

      return row.allowed
        ? { allowed: true }
        : {
            allowed: false,
            reason: "rate_limited",
            retryAfterSeconds: row.retry_after_seconds,
          };
    } catch {
      return { allowed: false, reason: "unavailable" };
    }
  }

  const now = (options.now ?? Date.now)();
  const limit = options.limit ?? DEFAULT_HISTORY_RATE_LIMIT;
  const windowMs = options.windowMs ?? DEFAULT_HISTORY_RATE_LIMIT_WINDOW_MS;
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const bucket = rateLimitBuckets.get(principal.id);

  if (!bucket || bucket.windowStart !== windowStart) {
    rateLimitBuckets.set(principal.id, { windowStart, count: 1 });
    return { allowed: true };
  }

  if (bucket.count >= limit) {
    return {
      allowed: false,
      reason: "rate_limited",
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((windowStart + windowMs - now) / 1_000),
      ),
    };
  }

  bucket.count += 1;
  return { allowed: true };
}

function isRateLimitRpcRow(
  value: unknown,
): value is { allowed: boolean; retry_after_seconds: number } {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { allowed?: unknown }).allowed === "boolean"
  );
}

function isPositiveInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0;
}

export function resetApprovalHistoryRateLimit(): void {
  rateLimitBuckets.clear();
}
