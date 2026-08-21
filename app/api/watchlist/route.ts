/**
 * watchlist route — 关注列表管理 API
 * watchlist route — wallet watchlist management API endpoint
 *
 * 这个路由用于管理当前用户的钱包关注列表，支持查询列表和添加新钱包两个核心操作。
 * This route manages the current user's wallet watchlist, supporting two core operations: list query and adding new wallets.
 * 主要用于：
 * Primarily used for:
 *  1. 获取当前用户关注的所有钱包地址列表（按添加时间倒序）
 *     Getting all wallet addresses followed by current user (ordered by add time descending)
 *  2. 向关注列表中添加新的钱包地址及其自定义标签
 *     Adding new wallet addresses and their custom labels to the watchlist
 *  3. 同时支持本地管理员会话（内存存储）和 Supabase 用户认证（数据库持久化）两种模式
 *     Supporting both local admin session (in-memory storage) and Supabase user auth (database persistence) modes
 *  4. 检测重复添加并返回 409 冲突状态码
 *     Detecting duplicate additions and returning 409 conflict status code
 */

import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import { hasLocalAdminSession } from "@/lib/auth/local-admin";
import {
  addLocalWatchlistWallet,
  listLocalWatchlist,
} from "@/lib/auth/local-watchlist";
import { hasSupabaseEnv, isEmailAllowed } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { apiError, createRequestId } from "@/lib/api/response";

type WatchlistRow = {
  address: string;
  label: string;
  added_at: string;
};

/**
 * 关注行映射 — 将数据库行格式转换为前端友好的 camelCase 格式
 * Watchlist row mapper — convert database row format to frontend-friendly camelCase format
 *
 * 将数据库返回的 snake_case 字段（added_at）转换为毫秒级时间戳（addedAt）。
 * Converts snake_case field (added_at) from database into millisecond timestamp (addedAt).
 *
 * @param row - 数据库返回的关注列表原始行数据
 * @param row - Raw watchlist row data returned from database
 * @returns 转换后的前端格式对象：{ address, label, addedAt(ms) }
 * @returns Converted frontend format object: { address, label, addedAt(ms) }
 */
function mapWatchlistRow(row: WatchlistRow) {
  return {
    address: row.address,
    label: row.label,
    addedAt: Date.parse(row.added_at),
  };
}

/**
 * GET 请求处理 — 获取当前用户的钱包关注列表
 * GET request handler — get current user's wallet watchlist
 *
 * 优先检查本地管理员会话，否则通过 Supabase 认证查询该用户的 wallet_watchlist 表。
 * Checks local admin session first, otherwise queries user's wallet_watchlist table via Supabase auth.
 *
 * 返回内容：
 * Response content:
 *  - wallets[]: 数组中每项包含 address、label、addedAt(时间戳ms)
 *  - wallets[]: Each array item contains address, label, addedAt(timestamp ms)
 *  - 列表按添加时间 added_at 倒序排列（最新添加的在前）
 *  - List sorted by added_at descending (newly added first)
 *
 * @param request - HTTP 请求对象（用于 Cookie 认证）
 * @param request - HTTP request object (for cookie-based auth)
 * @returns 关注列表 JSON 或认证/配置错误响应
 * @returns Watchlist JSON or auth/config error response
 */
export async function GET(request: Request) {
  const requestId = createRequestId();

  if (hasLocalAdminSession(request)) {
    return NextResponse.json({
      requestId,
      wallets: listLocalWatchlist(),
    });
  }

  if (!hasSupabaseEnv()) {
    return apiError(
      {
        code: "SUPABASE_NOT_CONFIGURED",
        message: "Supabase environment is not configured.",
        requestId,
      },
      503,
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return apiError(
      {
        code: "UNAUTHORIZED",
        message: "Authentication required.",
        requestId,
      },
      401,
    );
  }

  if (!user.email || !isEmailAllowed(user.email)) {
    await supabase.auth.signOut();
    return apiError(
      {
        code: "EMAIL_NOT_ALLOWED",
        message: "This email is not allowed to access the watchlist.",
        requestId,
      },
      403,
    );
  }

  const { data, error } = await supabase
    .from("wallet_watchlist")
    .select("address, label, added_at")
    .eq("user_id", user.id)
    .order("added_at", { ascending: false });

  if (error) {
    return apiError(
      {
        code: "WATCHLIST_FETCH_FAILED",
        message: error.message,
        requestId,
      },
      500,
    );
  }

  return NextResponse.json({
    requestId,
    wallets: ((data || []) as WatchlistRow[]).map(mapWatchlistRow),
  });
}

/**
 * POST 请求处理 — 向关注列表中添加新的钱包地址
 * POST request handler — add a new wallet address to the watchlist
 *
 * 从请求体中读取 address 和 label，进行格式校验后插入存储。
 * 重复添加会检测唯一约束冲突并返回 409 状态码。
 * Reads address and label from request body, performs format validation, then inserts into storage.
 * Duplicate additions trigger unique constraint conflict detection and return 409 status code.
 *
 * 请求体格式：
 * Request body format:
 * { address: "0x...", label?: "My Wallet" }
 * - address: 必填，必须是有效的 EVM 钱包地址
 * - address: required, must be a valid EVM wallet address
 * - label: 可选，默认为 "Watch Wallet"，不能为空字符串
 * - label: optional, defaults to "Watch Wallet", cannot be empty string
 *
 * 成功响应：HTTP 201 Created，返回新添加的 wallet 对象
 * Success response: HTTP 201 Created, returns newly added wallet object
 *
 * @param request - 包含 JSON 请求体的 HTTP 请求
 * @param request - HTTP request containing JSON body
 * @returns 201 成功 + 新钱包对象 或 标准化错误响应（400/401/403/409/500/503）
 * @returns 201 success + new wallet object or standardized error response (400/401/403/409/500/503)
 */
export async function POST(request: Request) {
  const requestId = createRequestId();

  const body = (await request.json()) as { address?: string; label?: string };
  const addressInput = body.address?.trim() || "";
  const labelInput = body.label?.trim() || "Watch Wallet";

  if (!isAddress(addressInput)) {
    return apiError(
      {
        code: "INVALID_ADDRESS",
        message: "Invalid address format.",
        requestId,
      },
      400,
    );
  }

  if (!labelInput) {
    return apiError(
      {
        code: "INVALID_LABEL",
        message: "Label cannot be empty.",
        requestId,
      },
      400,
    );
  }

  if (hasLocalAdminSession(request)) {
    const result = addLocalWatchlistWallet(addressInput, labelInput);
    if (result.duplicate) {
      return apiError(
        {
          code: "DUPLICATE_WALLET",
          message: "Wallet is already in your watchlist.",
          requestId,
        },
        409,
      );
    }

    return NextResponse.json(
      {
        requestId,
        wallet: result.wallet,
      },
      { status: 201 },
    );
  }

  if (!hasSupabaseEnv()) {
    return apiError(
      {
        code: "SUPABASE_NOT_CONFIGURED",
        message: "Supabase environment is not configured.",
        requestId,
      },
      503,
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return apiError(
      {
        code: "UNAUTHORIZED",
        message: "Authentication required.",
        requestId,
      },
      401,
    );
  }

  if (!user.email || !isEmailAllowed(user.email)) {
    await supabase.auth.signOut();
    return apiError(
      {
        code: "EMAIL_NOT_ALLOWED",
        message: "This email is not allowed to access the watchlist.",
        requestId,
      },
      403,
    );
  }

  const address = getAddress(addressInput);
  const { data, error } = await supabase
    .from("wallet_watchlist")
    .insert({
      user_id: user.id,
      address,
      label: labelInput,
    })
    .select("address, label, added_at")
    .single();

  if (error) {
    if (error.code === "23505") {
      return apiError(
        {
          code: "DUPLICATE_WALLET",
          message: "Wallet is already in your watchlist.",
          requestId,
        },
        409,
      );
    }

    return apiError(
      {
        code: "WATCHLIST_CREATE_FAILED",
        message: error.message,
        requestId,
      },
      500,
    );
  }

  return NextResponse.json(
    {
      requestId,
      wallet: mapWatchlistRow(data as WatchlistRow),
    },
    { status: 201 },
  );
}
