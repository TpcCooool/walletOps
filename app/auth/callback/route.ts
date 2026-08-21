/**
 * auth callback route — OAuth 登录回调处理
 * auth callback route — OAuth login callback handler
 *
 * 这个路由处理 Supabase OAuth 登录完成后的回调请求，负责兑换 code 为会话并执行后续跳转。
 * This route processes callback requests after Supabase OAuth login completion, exchanging code for session and performing redirects.
 * 主要用于：
 * Primarily used for:
 *  1. 接收第三方 OAuth 提供商（Google、GitHub 等）登录完成后的 code 参数
 *     Receiving the code parameter after third-party OAuth provider (Google, GitHub, etc.) login completion
 *  2. 调用 Supabase exchangeCodeForSession 将授权码换取用户会话
 *     Calling Supabase exchangeCodeForSession to exchange authorization code for user session
 *  3. 验证用户邮箱是否在允许列表中，不在列表中则强制登出
 *     Verifying user email is in allowlist, forcing sign-out if not in list
 *  4. 登录成功后跳转到指定页面（默认 /dashboard），失败跳转到 /login
 *     Redirecting to target page on success (default /dashboard), or /login on failure
 *
 * 该路由为纯重定向逻辑，不返回 JSON 响应，仅执行 307/308 跳转。
 * This route is pure redirect logic, returns no JSON responses, only performs 307/308 redirects.
 */

import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasSupabaseEnv, isEmailAllowed } from "@/lib/supabase/env";

/**
 * 跳转路径安全规范化 — 防止开放重定向攻击
 * Redirect path safe normalizer — prevent open redirect attacks
 *
 * 对 next 查询参数做严格校验：必须以单斜杠 "/" 开头且不能以 "//" 开头，否则回退到 /dashboard。
 * Strictly validates the next query parameter: must start with single "/" and not "//", otherwise falls back to /dashboard.
 *
 * @param rawValue - 原始跳转路径字符串（来自查询参数 next）
 * @param rawValue - Raw redirect path string (from query param next)
 * @returns 经过校验的安全内部路径，默认为 "/dashboard"
 * @returns Validated safe internal path, defaults to "/dashboard"
 */
function normalizeNextPath(rawValue: string | null) {
  if (!rawValue || !rawValue.startsWith("/") || rawValue.startsWith("//")) {
    return "/dashboard";
  }
  return rawValue;
}

/**
 * GET 请求处理 — Supabase OAuth 授权回调主入口
 * GET request handler — main entry for Supabase OAuth authorization callback
 *
 * 处理流程（任意步骤失败均跳转到 /login）：
 * Processing flow (any step failure redirects to /login):
 *  1. 检查 Supabase 环境变量是否配置
 *     Check if Supabase environment variables are configured
 *  2. 从 URL 查询参数中读取 code（授权码）和 next（跳转目标）
 *     Read code (auth code) and next (redirect target) from URL query params
 *  3. 调用 supabase.auth.exchangeCodeForSession 完成会话建立
 *     Call supabase.auth.exchangeCodeForSession to complete session establishment
 *  4. 校验用户邮箱是否在允许列表中，否则登出并跳 /login?error=email_not_allowed
 *     Validate user email is in allowlist, otherwise sign out and redirect to /login?error=email_not_allowed
 *  5. 跳转到指定的 next 路径或默认 /dashboard
 *     Redirect to specified next path or default /dashboard
 *
 * 查询参数：
 * Query parameters:
 *  - code: Supabase OAuth 授权码（必填）
 *  - code: Supabase OAuth authorization code (required)
 *  - next: 登录成功后跳转路径（可选，默认 /dashboard）
 *  - next: Redirect path after successful login (optional, default /dashboard)
 *
 * @param request - 包含 code 和 next 查询参数的 HTTP 请求
 * @param request - HTTP request containing code and next query parameters
 * @returns 始终返回 NextResponse.redirect 跳转响应，无 JSON 输出
 * @returns Always returns NextResponse.redirect response, no JSON output
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const nextPath = normalizeNextPath(url.searchParams.get("next"));
  const origin = url.origin;

  if (!hasSupabaseEnv()) {
    return NextResponse.redirect(`${origin}/login`);
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/login`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(`${origin}/login`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user?.email && !isEmailAllowed(user.email)) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=email_not_allowed`);
  }

  return NextResponse.redirect(`${origin}${nextPath}`);
}
