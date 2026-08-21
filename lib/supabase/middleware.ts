/**
 * Supabase 会话刷新中间件工具 — Next.js Middleware 中刷新用户会话
 * Supabase Session Refresh Middleware Utility — Refresh user session in Next.js Middleware
 *
 * 该模块为 Next.js Middleware（middleware.ts）提供 Supabase 会话刷新能力。
 * 由于 Supabase SSR 库在服务端需要手动同步 Cookie，本函数封装了 createServerClient
 * 的 cookies 适配器实现，确保中间件流程中会话能被正确刷新并写回响应。
 * This module provides Supabase session refresh capability for Next.js Middleware
 * (middleware.ts). Since the Supabase SSR library requires manual cookie sync
 * on the server side, this function encapsulates the cookies adapter implementation
 * for createServerClient, ensuring sessions are properly refreshed and written back
 * to the response during the middleware flow.
 *
 * 调用后返回 { supabase, response }：
 * Returns { supabase, response } after call:
 *  - supabase: 可用于后续调用 auth.getUser() / 数据库查询等
 *    supabase: usable for subsequent auth.getUser() / db queries etc.
 *  - response: 必须作为中间件最终返回值，否则 Cookie 写入会丢失
 *    response: MUST be used as the middleware's final return value,
 *    otherwise the cookie write will be lost
 */

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * 在中间件中创建 Supabase 服务端客户端并刷新会话 — 核心方法
 * Create Supabase Server Client and Refresh Session in Middleware — Core method
 *
 * 执行流程：
 * Execution flow:
 *  1. 基于当前 request 创建 NextResponse.next() 作为响应起点
 *     Create NextResponse.next() based on current request as starting response
 *  2. 创建带 cookies 适配器的 Supabase Server Client
 *     Create Supabase Server Client with cookies adapter
 *  3. 适配器实现：
 *     Adapter implementation:
 *       - getAll() 从 request.cookies 读取
 *         getAll() reads from request.cookies
 *       - setAll() 同时写入 request.cookies（供下游使用）和 response.cookies（返回浏览器）
 *         setAll() writes to both request.cookies (for downstream use) and response.cookies (back to browser)
 *  4. 调用 supabase.auth.getUser() 触发会话刷新逻辑（在需要时签发新的 access token）
 *     Call supabase.auth.getUser() to trigger session refresh logic (issues new access token when needed)
 *  5. 返回 { supabase, response } 供调用方进一步使用
 *     Return { supabase, response } for caller's further use
 *
 * ⚠️ 调用方必须使用返回的 response 作为中间件的最终响应，不能直接 NextResponse.next()。
 * ⚠️ Caller MUST use the returned response as the middleware's final response,
 * do NOT call NextResponse.next() directly.
 *
 * @param request Next.js 中间件收到的 NextRequest 对象
 *                NextRequest object received by Next.js middleware
 * @returns { supabase, response } 客户端实例及带 Set-Cookie 的响应对象
 *          { supabase, response } client instance and response object with Set-Cookie headers
 * @throws 如果 Supabase 环境变量缺失，getSupabaseEnv 会抛错
 *         getSupabaseEnv will throw if Supabase env vars are missing
 */
export async function updateSupabaseSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { supabaseUrl, supabaseAnonKey } = getSupabaseEnv();

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const cookie of cookiesToSet) {
          request.cookies.set(cookie.name, cookie.value);
        }
        response = NextResponse.next({ request });
        for (const cookie of cookiesToSet) {
          response.cookies.set(cookie.name, cookie.value, cookie.options);
        }
      },
    },
  });

  await supabase.auth.getUser();
  return { supabase, response };
}
