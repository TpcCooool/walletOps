/**
 * watchlist address route — 关注列表单地址管理 API
 * watchlist address route — watchlist single address management API endpoint
 *
 * 这个路由用于管理关注列表中单个钱包地址的操作，包括删除地址和更新标签。
 * This route handles operations for individual wallet addresses in the watchlist, including address deletion and label updates.
 * 主要用于：
 * Primarily used for:
 *  1. 从关注列表中删除指定的钱包地址
 *     Deleting a specified wallet address from the watchlist
 *  2. 更新关注列表中钱包地址的自定义标签
 *     Updating custom labels for wallet addresses in the watchlist
 *  3. 同时支持本地管理员会话和 Supabase 用户认证两种模式
 *     Supporting both local admin sessions and Supabase user authentication modes
 *
 * 删除操作为幂等（地址不存在时也返回成功），更新操作仅在地址存在时生效。
 * Delete operation is idempotent (returns success even if address doesn't exist); update only works if address exists.
 */

import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import { hasLocalAdminSession } from "@/lib/auth/local-admin";
import {
  deleteLocalWatchlistWallet,
  updateLocalWatchlistWallet,
} from "@/lib/auth/local-watchlist";
import { hasSupabaseEnv, isEmailAllowed } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { apiError, createRequestId } from "@/lib/api/response";

type RouteContext = {
  params: Promise<{ address: string }>;
};

/**
 * 认证用户获取 — 验证 Supabase 会话并获取当前登录用户
 * Authenticated user fetcher — verify Supabase session and get current logged-in user
 *
 * 执行多层检查：Supabase 环境是否配置 → 用户是否登录 → 用户邮箱是否在允许列表中。
 * Performs multi-level checks: is Supabase env configured → is user logged in → is user email in allowlist.
 *
 * @param requestId - 请求追踪 ID，用于错误响应关联
 * @param requestId - Request tracking ID for error response correlation
 * @returns 成功返回 { supabase, user } 对象，失败返回 { errorResponse } 可直接作为 HTTP 响应
 * @returns Returns { supabase, user } on success, or { errorResponse } that can be directly used as HTTP response on failure
 */
async function getAuthenticatedUser(requestId: string) {
  if (!hasSupabaseEnv()) {
    return {
      errorResponse: apiError(
        {
          code: "SUPABASE_NOT_CONFIGURED",
          message: "Supabase environment is not configured.",
          requestId,
        },
        503,
      ),
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      errorResponse: apiError(
        {
          code: "UNAUTHORIZED",
          message: "Authentication required.",
          requestId,
        },
        401,
      ),
    };
  }

  if (!user.email || !isEmailAllowed(user.email)) {
    await supabase.auth.signOut();
    return {
      errorResponse: apiError(
        {
          code: "EMAIL_NOT_ALLOWED",
          message: "This email is not allowed to access the watchlist.",
          requestId,
        },
        403,
      ),
    };
  }

  return { supabase, user };
}

/**
 * DELETE 请求处理 — 从关注列表中删除指定钱包地址
 * DELETE request handler — delete specified wallet address from watchlist
 *
 * 优先使用本地管理员会话，否则通过 Supabase 认证后删除对应行。
 * Uses local admin session first, otherwise deletes corresponding row after Supabase authentication.
 *
 * 路由参数：
 * Route parameters:
 *  - address: 要删除的目标钱包地址（EVM checksum 格式）
 *  - address: Target wallet address to delete (EVM checksum format)
 *
 * @param _request - HTTP 请求对象（本地会话模式下使用 Cookie 认证）
 * @param _request - HTTP request object (cookie-based auth for local session mode)
 * @param context - 包含钱包地址参数的路由上下文
 * @param context - Route context with wallet address parameter
 * @returns 删除成功返回 { ok: true }，失败返回标准化错误响应
 * @returns Returns { ok: true } on successful deletion, or standardized error response on failure
 */
export async function DELETE(_request: Request, context: RouteContext) {
  const requestId = createRequestId();
  const { address } = await context.params;
  if (!isAddress(address)) {
    return apiError(
      {
        code: "INVALID_ADDRESS",
        message: "Invalid address format.",
        requestId,
      },
      400,
    );
  }

  const normalizedAddress = getAddress(address);

  if (hasLocalAdminSession(_request)) {
    deleteLocalWatchlistWallet(normalizedAddress);
    return NextResponse.json({
      requestId,
      ok: true,
    });
  }

  const auth = await getAuthenticatedUser(requestId);
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { error } = await auth.supabase
    .from("wallet_watchlist")
    .delete()
    .eq("user_id", auth.user.id)
    .eq("address", normalizedAddress);

  if (error) {
    return apiError(
      {
        code: "WATCHLIST_DELETE_FAILED",
        message: error.message,
        requestId,
      },
      500,
    );
  }

  return NextResponse.json({
    requestId,
    ok: true,
  });
}

/**
 * PATCH 请求处理 — 更新关注列表中指定钱包地址的标签
 * PATCH request handler — update label for specified wallet address in watchlist
 *
 * 从请求体中读取新的 label 字段，优先本地管理员会话，否则使用 Supabase 更新。
 * Reads new label field from request body, uses local admin session first, otherwise Supabase update.
 *
 * 路由参数：
 * Route parameters:
 *  - address: 要更新标签的目标钱包地址
 *  - address: Target wallet address whose label should be updated
 *
 * 请求体格式：
 * Request body format:
 * { label: string }
 *
 * @param request - 包含 JSON 请求体（label 字段）的 HTTP 请求
 * @param request - HTTP request containing JSON body (label field)
 * @param context - 包含钱包地址参数的路由上下文
 * @param context - Route context with wallet address parameter
 * @returns 更新成功返回更新后的 wallet 对象（含 address、label、addedAt），失败返回标准化错误
 * @returns Returns updated wallet object (address, label, addedAt) on success, or standardized error on failure
 */
export async function PATCH(request: Request, context: RouteContext) {
  const requestId = createRequestId();
  const { address } = await context.params;
  if (!isAddress(address)) {
    return apiError(
      {
        code: "INVALID_ADDRESS",
        message: "Invalid address format.",
        requestId,
      },
      400,
    );
  }

  const body = (await request.json()) as { label?: string };
  const label = body.label?.trim() || "";
  if (!label) {
    return apiError(
      {
        code: "INVALID_LABEL",
        message: "Label cannot be empty.",
        requestId,
      },
      400,
    );
  }

  const normalizedAddress = getAddress(address);

  if (hasLocalAdminSession(request)) {
    const wallet = updateLocalWatchlistWallet(normalizedAddress, label);
    if (!wallet) {
      return apiError(
        {
          code: "WATCHLIST_UPDATE_FAILED",
          message: "Wallet was not found in the local watchlist.",
          requestId,
        },
        404,
      );
    }

    return NextResponse.json({
      requestId,
      wallet,
    });
  }

  const auth = await getAuthenticatedUser(requestId);
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { data, error } = await auth.supabase
    .from("wallet_watchlist")
    .update({ label })
    .eq("user_id", auth.user.id)
    .eq("address", normalizedAddress)
    .select("address, label, added_at")
    .single();

  if (error) {
    return apiError(
      {
        code: "WATCHLIST_UPDATE_FAILED",
        message: error.message,
        requestId,
      },
      500,
    );
  }

  return NextResponse.json({
    requestId,
    wallet: {
      address: data.address,
      label: data.label,
      addedAt: Date.parse(data.added_at),
    },
  });
}
