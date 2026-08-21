/**
 * Supabase 浏览器客户端工厂 — 客户端组件创建 Supabase 实例
 * Supabase Browser Client Factory — Create Supabase instance for client components
 *
 * 该模块封装了浏览器端（客户端组件 / Client Component）Supabase 客户端的创建流程，
 * 通过 `@supabase/ssr` 的 `createBrowserClient` 方法，自动使用 Cookie 持久化用户会话。
 * This module encapsulates the Supabase client creation flow for the browser
 * (client components / Client Components). It uses `createBrowserClient` from
 * `@supabase/ssr` to automatically persist user sessions via cookies.
 *
 * ⚠️ 此文件仅用于客户端组件。在服务端组件或 API 路由中请使用 server.ts 对应的方法。
 * ⚠️ This file is only for client components. In server components or API routes
 * please use the corresponding methods in server.ts.
 */

import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * 创建 Supabase 浏览器客户端实例 — 用于客户端组件
 * Create Supabase Browser Client Instance — For use in client components
 *
 * 从 env.ts 获取 URL 和 anon key 后创建客户端实例。
 * 会话管理通过浏览器的 Cookie 自动完成（无需手动处理 token）。
 * Creates the client instance after obtaining the URL and anon key from env.ts.
 * Session management is done automatically via browser cookies (no manual token handling needed).
 *
 * @returns 可直接用于查询、认证等操作的 Supabase 客户端
 *          Supabase client that can be directly used for queries, auth, etc.
 * @throws 如果环境变量 NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY 未配置，
 *         会在 getSupabaseEnv 处抛出错误
 *         Throws at getSupabaseEnv if env vars NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY
 *         are not configured
 */
export function createSupabaseBrowserClient() {
  const { supabaseUrl, supabaseAnonKey } = getSupabaseEnv();

  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}
