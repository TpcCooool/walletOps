/**
 * local-login route — 本地管理员登录 API
 * local-login route — local admin login API endpoint
 *
 * 这个路由用于处理本地管理员账号的登录验证，通过 Cookie 设置会话状态。
 * This route handles local admin account login verification and sets session state via cookies.
 * 主要用于：
 * Primarily used for:
 *  1. 开发环境和 MVP 阶段的快速本地登录
 *     Quick local login during development and MVP stages
 *  2. 无需配置 Supabase 时的简化认证方案
 *     Simplified authentication without requiring Supabase configuration
 *  3. 通过环境变量启用/禁用本地登录功能
 *     Enabling/disabling local login functionality via environment variables
 *
 * 登录成功后会设置 httpOnly 的 Cookie，有效期为 8 小时。
 * Sets an httpOnly cookie with 8-hour validity upon successful login.
 */

import { NextResponse } from "next/server";
import {
  isLocalAdminCredential,
  isLocalAdminLoginEnabled,
  localAdminCookieName,
} from "@/lib/auth/local-admin";

/**
 * POST 请求处理 — 执行本地管理员登录
 * POST request handler — execute local admin login
 *
 * 接收用户名和密码进行验证，验证成功后设置认证 Cookie。
 * Accepts username and password for verification, sets authentication cookie on success.
 * 处理流程：
 * Processing flow:
 *  1. 检查本地登录功能是否已启用
 *     Check if local login feature is enabled
 *  2. 从请求体中解析用户名和密码
 *     Parse username and password from request body
 *  3. 验证凭证是否匹配预设的本地管理员账号
 *     Verify credentials against configured local admin account
 *  4. 验证成功后设置 httpOnly Cookie 并返回成功响应
 *     Set httpOnly cookie and return success response on valid credentials
 *
 * @param request - 包含登录凭证 JSON 体的 HTTP 请求对象
 * @param request - HTTP request object containing login credentials JSON body
 * @returns 登录成功返回 { ok: true } 并设置 Cookie，失败返回对应错误状态码
 * @returns Returns { ok: true } with cookie set on success, or corresponding error status code on failure
 */
export async function POST(request: Request) {
  if (!isLocalAdminLoginEnabled(request.url)) {
    return NextResponse.json({ message: "Local login is disabled." }, { status: 404 });
  }

  const body = (await request.json()) as {
    username?: string;
    password?: string;
  };

  if (!isLocalAdminCredential(body.username ?? "", body.password ?? "")) {
    return NextResponse.json({ message: "Invalid local credentials." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(localAdminCookieName, "1", {
    httpOnly: true,
    maxAge: 60 * 60 * 8,
    path: "/",
    sameSite: "lax",
  });

  return response;
}
