/**
 * logout route — 用户登出 API
 * logout route — user logout API endpoint
 *
 * 这个路由用于处理用户登出操作，同时清理 Supabase 会话和本地管理员 Cookie。
 * This route handles user logout operations, clearing both Supabase sessions and local admin cookies.
 * 主要用于：
 * Primarily used for:
 *  1. 结束当前用户的认证会话
 *     Terminating the current user's authentication session
 *  2. 清除本地管理员登录 Cookie
 *     Clearing local admin login cookies
 *  3. 兼容 Supabase 认证和本地管理员两种认证模式
 *     Supporting both Supabase auth and local admin authentication modes
 *
 * 无论是否配置了 Supabase，都会尝试清理本地 Cookie。
 * Local cookies are always cleared regardless of Supabase configuration.
 */

import { NextResponse } from "next/server";
import { localAdminCookieName } from "@/lib/auth/local-admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasSupabaseEnv } from "@/lib/supabase/env";

/**
 * POST 请求处理 — 执行用户登出
 * POST request handler — execute user logout
 *
 * 依次执行 Supabase 登出（如果已配置）和本地 Cookie 清理，确保所有认证状态被清除。
 * Sequentially performs Supabase sign-out (if configured) and local cookie cleanup to ensure all auth state is cleared.
 * 处理流程：
 * Processing flow:
 *  1. 如果配置了 Supabase 环境，调用 signOut() 结束服务端会话
 *     Call signOut() to terminate server session if Supabase env is configured
 *  2. 删除本地管理员认证 Cookie
 *     Delete the local admin authentication cookie
 *  3. 返回统一的成功响应
 *     Return a unified success response
 *
 * @returns 始终返回 { ok: true } 的成功响应
 * @returns Always returns a success response with { ok: true }
 */
export async function POST() {
  if (hasSupabaseEnv()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.delete(localAdminCookieName);
  return response;
}
