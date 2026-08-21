/**
 * 本地管理员鉴权模块 — 开发环境简易登录系统
 * Local Admin Auth Module — Simple login system for development environment
 *
 * 该模块提供了仅在本地/非生产环境启用的管理员登录功能，
 * 用于在不配置完整 Supabase Auth 的情况下快速访问仪表盘功能。
 * 安全性设计：生产环境自动禁用 + 限定 localhost 等本地 hostname。
 * This module provides admin login functionality enabled only in local/non-production
 * environments, for quickly accessing dashboard features without configuring
 * full Supabase Auth. Security design: auto-disabled in production + restricted
 * to local hostnames like localhost.
 *
 * 主要功能：
 * Main features:
 *  1. isLocalAdminLoginEnabled: 根据当前环境和请求 URL 判断本地登录是否可用
 *     isLocalAdminLoginEnabled: Determine if local login is available based on env and request URL
 *  2. isLocalAdminCredential: 校验用户名密码是否匹配本地默认凭证
 *     isLocalAdminCredential: Verify if username/password matches local default credentials
 *  3. hasLocalAdminSession: 从请求 Cookie 中检查是否存在有效的本地管理员会话
 *     hasLocalAdminSession: Check if a valid local admin session exists from request Cookie
 *  4. parseCookieHeader: 内部辅助：将 Cookie 请求头解析为 Map 结构
 *     parseCookieHeader: Internal helper: parse Cookie header into Map structure
 */

/**
 * 本地管理员默认用户名 — 开发环境免配置登录
 * Local Admin Default Username — Login without config in dev environment
 *
 * 硬编码值 "admin"，仅在本地开发有效。
 * Hardcoded value "admin", only valid in local development.
 */
export const localAdminUsername = "admin";

/**
 * 本地管理员默认密码 — 开发环境免配置登录
 * Local Admin Default Password — Login without config in dev environment
 *
 * ⚠️ 仅用于本地开发，严禁将此值用于任何生产环境配置！
 * ⚠️ For local development only, NEVER use this value for any production configuration!
 */
const localAdminPassword = "admin";

/**
 * 本地管理员会话 Cookie 名称 — 用于识别已登录的本地会话
 * Local Admin Session Cookie Name — Used to identify logged-in local sessions
 *
 * Cookie 值为 "1" 时表示已通过本地管理员登录。
 * Cookie value of "1" means logged in via local admin.
 */
export const localAdminCookieName = "web3_local_admin";

/**
 * 被认可的本地 hostname 集合 — 允许启用本地管理员登录的域名白名单
 * Approved Local Hostname Set — Domain whitelist that allows local admin login
 *
 * 包含 IPv4 回环 (127.0.0.1)、IPv6 回环 (::1) 和 localhost 域名。
 * Includes IPv4 loopback (127.0.0.1), IPv6 loopback (::1) and localhost hostname.
 */
const localHostnames = new Set(["localhost", "127.0.0.1", "::1"]);

/**
 * 判断本地管理员登录是否启用 — 环境 + hostname 双重校验
 * Check if Local Admin Login is Enabled — Env + hostname double validation
 *
 * 启用条件（必须同时满足）：
 * Enable conditions (must both be satisfied):
 *  1. NODE_ENV 不等于 "production"（生产环境始终关闭）
 *     NODE_ENV is not "production" (always off in production)
 *  2. 请求 URL 的 hostname 存在于 localHostnames 白名单中
 *     Request URL hostname exists in the localHostnames whitelist
 *
 * 这样可以防止在生产或公网部署时意外暴露简易登录入口。
 * This prevents accidentally exposing the simple login entrypoint in production
 * or public network deployments.
 *
 * @param requestUrl 完整的请求 URL 字符串（含协议、hostname、path 等）
 *                   Full request URL string (includes protocol, hostname, path, etc.)
 * @returns 当前请求上下文中本地管理员登录是否可用
 *          Whether local admin login is available in the current request context
 */
export function isLocalAdminLoginEnabled(requestUrl: string) {
  const { hostname } = new URL(requestUrl);
  return process.env.NODE_ENV !== "production" && localHostnames.has(hostname);
}

/**
 * 校验本地管理员凭证 — 用户名密码是否匹配
 * Validate Local Admin Credentials — Username/password match check
 *
 * ⚠️ 仅供开发环境使用，调用前应先通过 isLocalAdminLoginEnabled 确认环境安全。
 * ⚠️ For dev environment only; caller should first confirm safe env via
 * isLocalAdminLoginEnabled.
 *
 * 比对前会对 username 做 trim 处理（password 保持原样，避免误截断合法字符）。
 * Username is trimmed before comparison (password is kept as-is to avoid accidentally
 * truncating legitimate characters).
 *
 * @param username 待校验的用户名
 *                 Username to validate
 * @param password 待校验的密码
 *                 Password to validate
 * @returns 是否匹配本地管理员凭证（true = 匹配）
 *          Whether it matches the local admin credentials (true = match)
 */
export function isLocalAdminCredential(username: string, password: string) {
  return username.trim() === localAdminUsername && password === localAdminPassword;
}

/**
 * 解析 HTTP Cookie 请求头 — 内部辅助函数
 * Parse HTTP Cookie Header — Internal helper function
 *
 * 将 "name1=value1; name2=value2" 格式的 Cookie 字符串解析为 Map 结构，
 * 支持 URL 编码的 value，空 Cookie 字符串返回空 Map。
 * Parses Cookie strings in "name1=value1; name2=value2" format into a Map structure,
 * supports URL-encoded values, empty Cookie strings return empty Map.
 *
 * @param cookieHeader Cookie 请求头的原始值，可能为 null（Request.headers.get 可能返回 null）
 *                     Raw value of the Cookie header, may be null (Request.headers.get may return null)
 * @returns Map<name, decodedValue>，键为 Cookie 名，值为 URL 解码后的 Cookie 值
 *          Map<name, decodedValue>, key is cookie name, value is URL-decoded cookie value
 */
function parseCookieHeader(cookieHeader: string | null) {
  return new Map(
    (cookieHeader ?? "")
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const separatorIndex = part.indexOf("=");
        if (separatorIndex === -1) {
          return [part, ""] as const;
        }
        return [
          part.slice(0, separatorIndex),
          decodeURIComponent(part.slice(separatorIndex + 1)),
        ] as const;
      }),
  );
}

/**
 * 检查请求是否携带有效的本地管理员会话 — Cookie 验证
 * Check if Request Carries Valid Local Admin Session — Cookie verification
 *
 * 校验流程：
 * Verification flow:
 *  1. 首先调用 isLocalAdminLoginEnabled 判断当前环境是否允许本地登录
 *     First call isLocalAdminLoginEnabled to see if local login is allowed in current env
 *  2. 从请求头解析 Cookie
 *     Parse Cookie from request headers
 *  3. 检查名为 web3_local_admin 的 Cookie 值是否等于 "1"
 *     Check if cookie named web3_local_admin equals "1"
 *
 * 任何一步不满足即返回 false，确保本地会话不会在意外环境下生效。
 * If any step fails returns false, ensuring local sessions never take effect
 * in unexpected environments.
 *
 * @param request 传入的 HTTP 请求对象，用于读取 URL 和 Cookie 请求头
 *                Incoming HTTP request object, used to read URL and Cookie header
 * @returns 是否存在有效的本地管理员会话
 *          Whether a valid local admin session exists
 */
export function hasLocalAdminSession(request: Request) {
  if (!isLocalAdminLoginEnabled(request.url)) {
    return false;
  }

  const cookies = parseCookieHeader(request.headers.get("cookie"));
  return cookies.get(localAdminCookieName) === "1";
}
