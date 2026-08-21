/**
 * Supabase 服务端客户端工厂 — 服务端组件 / API 路由创建 Supabase 实例
 * Supabase Server Client Factory — Create Supabase instance for server components / API routes
 *
 * 该模块封装了 Next.js 服务端环境（Server Components、Route Handlers、Server Actions）
 * 下 Supabase 客户端的创建流程。通过 `@supabase/ssr` 的 `createServerClient` 配合
 * Next.js 内置的 `cookies()` API，自动从请求/响应中读写 Session Cookie。
 * This module encapsulates the Supabase client creation flow for Next.js server
 * environments (Server Components, Route Handlers, Server Actions). It uses
 * `createServerClient` from `@supabase/ssr` together with Next.js built-in
 * `cookies()` API to automatically read/write Session Cookies from/to requests/responses.
 *
 * ⚠️ 注意：由于使用了 await cookies()，此函数必须在支持 Server Context 的
 *    环境中调用（不能在客户端组件中使用）。
 * ⚠️ Note: Because it uses await cookies(), this function must be called in
 *    environments that support Server Context (cannot be used in client components).
 */

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * 创建 Supabase 服务端客户端实例 — 用于服务端组件 / API 路由
 * Create Supabase Server Client Instance — For use in server components / API routes
 *
 * cookies 适配器实现说明：
 * Cookies adapter implementation notes:
 *  - getAll() 直接读取当前请求的 Cookie Store
 *    getAll() reads the current request's Cookie Store directly
 *  - setAll() 遍历写入 Cookie Store，会由 Next.js 自动附加到响应的 Set-Cookie 头
 *    setAll() writes iteratively to the Cookie Store, which Next.js automatically
 *    appends to the response's Set-Cookie headers
 *
 * 典型用法：
 * Typical usage:
 * ```ts
 * const supabase = await createSupabaseServerClient();
 * const { data } = await supabase.from("watchlist").select();
 * ```
 *
 * @returns Supabase SSR 客户端实例，可用于 auth + 数据库查询 + 存储等操作
 *          Supabase SSR client instance, usable for auth + db queries + storage etc.
 * @throws 如果 Supabase 环境变量缺失，getSupabaseEnv 会抛错
 *         getSupabaseEnv will throw if Supabase env vars are missing
 */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const { supabaseUrl, supabaseAnonKey } = getSupabaseEnv();

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        for (const cookie of cookiesToSet) {
          cookieStore.set(cookie.name, cookie.value, cookie.options);
        }
      },
    },
  });
}
