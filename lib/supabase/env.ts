/**
 * Supabase 环境变量与权限配置模块 — 读取配置 + 邮箱白名单判断
 * Supabase Environment Variables and Permission Config Module — Read config + email whitelist checks
 *
 * 该模块集中管理 Supabase 相关的环境变量读取、校验以及邮箱访问控制（白名单）逻辑，
 * 被 client.ts / server.ts / middleware.ts 等其他 Supabase 模块共同依赖。
 * This module centrally manages the reading and validation of Supabase-related
 * environment variables, plus email access control (whitelist) logic. It is
 * a shared dependency of other Supabase modules like client.ts / server.ts / middleware.ts.
 *
 * 环境变量兼容说明：
 * Env var compatibility notes:
 *  - SUPABASE_ANON_KEY 同时兼容 NEXT_PUBLIC_SUPABASE_ANON_KEY（旧命名）和
 *    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY（新命名）
 *    SUPABASE_ANON_KEY supports both NEXT_PUBLIC_SUPABASE_ANON_KEY (legacy naming)
 *    and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (new naming)
 *  - ALLOWED_EMAILS / ALLOWED_EMAIL_DOMAINS 支持带或不带 NEXT_PUBLIC_ 前缀
 *    ALLOWED_EMAILS / ALLOWED_EMAIL_DOMAINS support with or without NEXT_PUBLIC_ prefix
 *
 * 主要功能：
 * Main features:
 *  1. readSupabaseEnv (internal): 从环境变量读取 Supabase URL 和 anon key
 *     readSupabaseEnv (internal): Read Supabase URL and anon key from env vars
 *  2. hasSupabaseEnv: 检查 Supabase 环境变量是否已正确配置（非严格）
 *     hasSupabaseEnv: Check whether Supabase env vars are correctly configured (non-strict)
 *  3. getSupabaseEnv: 严格读取 Supabase 配置，缺失则抛出明确错误
 *     getSupabaseEnv: Strictly read Supabase config, throw clear error if missing
 *  4. getAllowedEmailConfig: 从环境变量读取邮箱白名单配置（精确邮箱 + 域名）
 *     getAllowedEmailConfig: Read email whitelist config from env vars (exact emails + domains)
 *  5. isEmailAllowed: 综合判断指定邮箱是否被白名单规则允许
 *     isEmailAllowed: Comprehensively check whether a specified email is allowed by whitelist rules
 */

import { isEmailAllowedByConfig, parseCsv } from "@/lib/auth/allowed-emails";

/**
 * 读取 Supabase 环境变量 — 内部基础工具函数（无校验仅读取）
 * Read Supabase Environment Variables — Internal base utility (no validation, only reads)
 *
 * 不会抛出异常，缺失时返回空字符串；调用方（getSupabaseEnv / hasSupabaseEnv）自行决定是否报错。
 * Does not throw exceptions; returns empty strings on missing values. Callers
 * (getSupabaseEnv / hasSupabaseEnv) decide on their own whether to error.
 *
 * @returns { supabaseUrl, supabaseAnonKey } 两项均可能为空字符串
 *          { supabaseUrl, supabaseAnonKey } both may be empty strings
 */
function readSupabaseEnv() {
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || "";
  const legacyAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";

  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "",
    supabaseAnonKey: legacyAnonKey || publishableKey,
  };
}

/**
 * 读取邮箱白名单环境变量配置 — 精确邮箱列表 + 域名列表
 * Read Email Whitelist Env Var Configuration — Exact email list + domain list
 *
 * 支持的环境变量（按优先级）：
 * Supported env vars (by priority):
 *  - ALLOWED_EMAILS 优先于 NEXT_PUBLIC_ALLOWED_EMAILS
 *    ALLOWED_EMAILS takes precedence over NEXT_PUBLIC_ALLOWED_EMAILS
 *  - ALLOWED_EMAIL_DOMAINS 优先于 NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS
 *    ALLOWED_EMAIL_DOMAINS takes precedence over NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS
 *
 * @returns { allowedEmails, allowedDomains } 两个数组均可能为空
 *          { allowedEmails, allowedDomains } both arrays may be empty
 */
export function getAllowedEmailConfig() {
  const allowedEmails = parseCsv(
    process.env.ALLOWED_EMAILS || process.env.NEXT_PUBLIC_ALLOWED_EMAILS,
  );
  const allowedDomains = parseCsv(
    process.env.ALLOWED_EMAIL_DOMAINS ||
      process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS,
  );

  return { allowedEmails, allowedDomains };
}

/**
 * 判断邮箱是否被白名单规则允许 — 对外便捷入口
 * Check if Email is Allowed by Whitelist Rules — Public convenience entrypoint
 *
 * 内部通过 getAllowedEmailConfig 读取环境变量配置后，委托给
 * isEmailAllowedByConfig 进行实际判断。
 * Internally reads env config via getAllowedEmailConfig and delegates to
 * isEmailAllowedByConfig for the actual check.
 *
 * @param email 待校验的邮箱地址
 *              Email address to validate
 * @returns true = 允许访问 / false = 拒绝访问
 *          true = access allowed / false = access denied
 */
export function isEmailAllowed(email: string) {
  const { allowedEmails, allowedDomains } = getAllowedEmailConfig();
  return isEmailAllowedByConfig({ email, allowedEmails, allowedDomains });
}

/**
 * 检查 Supabase 环境变量是否已配置 — 非严格（返回 Boolean）
 * Check if Supabase Environment Variables are Configured — Non-strict (returns Boolean)
 *
 * 仅用于优雅降级的场景，例如 UI 上判断是否展示 Supabase 登录入口。
 * 如果需要真正使用 Supabase 请调用 getSupabaseEnv，缺失时会抛错。
 * Only used for graceful-degradation scenarios, e.g. UI deciding whether to
 * show Supabase login entry. If actually using Supabase please call getSupabaseEnv
 * which will throw on missing values.
 *
 * @returns URL 和 anon key 是否都为非空字符串
 *          Whether both URL and anon key are non-empty strings
 */
export function hasSupabaseEnv() {
  const { supabaseUrl, supabaseAnonKey } = readSupabaseEnv();
  return Boolean(supabaseUrl && supabaseAnonKey);
}

/**
 * 严格读取 Supabase 环境变量配置 — 缺失时抛出清晰的错误信息
 * Strictly Read Supabase Env Config — Throw clear error messages on missing values
 *
 * 所有需要真实连接 Supabase 的模块（client/server/middleware）都应该
 * 通过此函数获取配置，而不是直接读 process.env，以保证错误信息一致。
 * All modules that need to actually connect to Supabase (client/server/middleware)
 * should obtain their config through this function instead of reading process.env
 * directly, for consistent error messages.
 *
 * @returns { supabaseUrl, supabaseAnonKey } 两项均保证非空
 *          { supabaseUrl, supabaseAnonKey } both guaranteed non-empty
 * @throws Error 如果 NEXT_PUBLIC_SUPABASE_URL 或 key 缺失则抛出友好提示
 *         Throws Error with friendly prompt if NEXT_PUBLIC_SUPABASE_URL or key is missing
 */
export function getSupabaseEnv() {
  const { supabaseUrl, supabaseAnonKey } = readSupabaseEnv();

  if (!supabaseUrl) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is required for Supabase integration.");
  }
  if (!supabaseAnonKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required for Supabase integration.",
    );
  }

  return {
    supabaseUrl,
    supabaseAnonKey,
  };
}
