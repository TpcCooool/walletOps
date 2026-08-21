/**
 * CORS 跨域工具模块 — API 路由跨域响应处理
 * CORS Utility Module — Cross-origin response handling for API routes
 *
 * 该模块为 Next.js API 路由提供统一的跨域资源共享（CORS）处理能力，
 * 包括动态 Origin 校验、标准 CORS 响应头生成、以及便捷的 JSON 响应包装方法。
 * This module provides unified Cross-Origin Resource Sharing (CORS) handling
 * capabilities for Next.js API routes, including dynamic Origin validation,
 * standard CORS response header generation, and convenient JSON response wrappers.
 *
 * 主要功能：
 * Main features:
 *  1. 从环境变量读取允许的 Origin 列表（支持逗号分隔多个域名）
 *     Read allowed Origin list from environment variables (comma-separated multiple domains)
 *  2. 动态生成 CORS 响应头（Allow-Origin / Methods / Headers / Max-Age）
 *     Dynamically generate CORS response headers (Allow-Origin / Methods / Headers / Max-Age)
 *  3. 提供 corsJson 快捷方法，一步返回带 CORS 头的 JSON 响应
 *     Provide corsJson shortcut to return JSON response with CORS headers in one step
 *  4. 提供 corsPreflight 快捷方法，处理 OPTIONS 预检请求
 *     Provide corsPreflight shortcut to handle OPTIONS preflight requests
 */

/**
 * 默认允许的请求头列表 — 通用 API 场景常用头部
 * Default Allowed Request Headers — Commonly used headers for general API scenarios
 *
 * 包含 Content-Type（JSON 请求体）和 Authorization（身份认证 Bearer Token）。
 * Includes Content-Type (JSON request body) and Authorization (auth Bearer Token).
 */
const defaultAllowedHeaders = "Content-Type, Authorization";

/**
 * 默认允许的 HTTP 方法列表 — 只读 API 的最小集合
 * Default Allowed HTTP Methods — Minimal set for read-only APIs
 *
 * 默认仅允许 GET 和 OPTIONS（预检），需要写操作的路由可在 getCorsHeaders 返回后自行扩展。
 * By default only GET and OPTIONS (preflight) are allowed; routes needing write
 * operations can extend after getCorsHeaders returns.
 */
const defaultAllowedMethods = "GET, OPTIONS";

/**
 * 获取允许跨域的 Origin 列表 — 从环境变量解析
 * Get Allowed CORS Origins List — Parse from environment variables
 *
 * 从 CORS_ALLOWED_ORIGINS 环境变量读取配置，支持逗号分隔多个域名，
 * 自动去除空项和多余的空白字符。
 * Reads configuration from CORS_ALLOWED_ORIGINS env var, supports comma-separated
 * multiple domains, automatically removes empty items and extra whitespace.
 *
 * @returns 经过去重和清洗后的 Origin 字符串数组
 *          Array of Origin strings after deduplication and cleanup
 */
function getAllowedOrigins() {
  return (process.env.CORS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * 生成 CORS 响应头 — 根据请求动态决定允许的 Origin
 * Generate CORS Response Headers — Dynamically determine allowed Origin based on request
 *
 * 决策逻辑：
 * Decision logic:
 *  1. 如果环境变量未配置允许的 Origin，则回退到应用自身的 Origin（同源策略）
 *     If allowed Origins are not configured in env, fallback to app's own Origin (same-origin)
 *  2. 如果配置了列表，且请求的 Origin 在列表中，则返回请求的 Origin
 *     If list is configured and request Origin is in the list, return the request Origin
 *  3. 如果请求的 Origin 不在列表中，则返回列表中第一个作为兜底
 *     If request Origin is not in the list, return the first in the list as fallback
 *
 * 同时包含 Max-Age=86400（预检缓存一天）和 Vary: Origin（CDN/缓存正确区分）。
 * Also includes Max-Age=86400 (preflight cache one day) and Vary: Origin (CDN/cache correct distinction).
 *
 * @param request 传入的 HTTP 请求对象，用于读取 Origin 和计算自身 Origin
 *                Incoming HTTP request object, used to read Origin and compute self Origin
 * @returns 标准 CORS 响应头键值对对象
 *          Standard CORS response headers key-value object
 */
export function getCorsHeaders(request: Request) {
  const origin = request.headers.get("origin");
  const appOrigin = new URL(request.url).origin;
  const allowedOrigins = getAllowedOrigins();
  const allowedOrigin =
    allowedOrigins.length === 0
      ? appOrigin
      : origin && allowedOrigins.includes(origin)
        ? origin
        : allowedOrigins[0];

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": defaultAllowedMethods,
    "Access-Control-Allow-Headers": defaultAllowedHeaders,
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/**
 * 返回带 CORS 头的 JSON 响应 — 便捷包装方法
 * Return JSON Response with CORS Headers — Convenience wrapper method
 *
 * 在 Response.json() 的基础上自动注入 CORS 响应头，同时支持通过 init 参数
 * 覆盖或追加自定义头部（自定义头部优先级更高）。
 * Automatically injects CORS response headers on top of Response.json(), and
 * also supports overriding or appending custom headers via the init parameter
 * (custom headers take higher priority).
 *
 * @param request 传入的 HTTP 请求对象，用于 getCorsHeaders 动态计算 Origin
 *                Incoming HTTP request object, used by getCorsHeaders for dynamic Origin calculation
 * @param body    需要序列化为 JSON 的响应体内容
 *                Response body content to be serialized as JSON
 * @param init    可选的 Response 初始化参数（status、headers 等）
 *                Optional Response init parameters (status, headers, etc.)
 * @returns 带有正确 CORS 头的 Response 对象
 *          Response object with correct CORS headers
 */
export function corsJson<T>(request: Request, body: T, init?: ResponseInit) {
  return Response.json(body, {
    ...init,
    headers: {
      ...getCorsHeaders(request),
      ...init?.headers,
    },
  });
}

/**
 * 返回 CORS 预检响应 — 处理 OPTIONS 预检请求
 * Return CORS Preflight Response — Handle OPTIONS preflight requests
 *
 * 返回 HTTP 204 No Content 状态码，不含响应体，仅包含标准 CORS 头。
 * 浏览器在发送跨域非简单请求（如 POST+JSON、自定义头部）前会自动发起此预检。
 * Returns HTTP 204 No Content status with no body, only standard CORS headers.
 * Browsers automatically trigger this preflight before sending cross-origin
 * non-simple requests (e.g. POST+JSON, custom headers).
 *
 * @param request 传入的 HTTP 请求对象，用于 getCorsHeaders 动态计算 Origin
 *                Incoming HTTP request object, used by getCorsHeaders for dynamic Origin calculation
 * @returns HTTP 204 带 CORS 头的空响应
 *          Empty HTTP 204 response with CORS headers
 */
export function corsPreflight(request: Request) {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(request),
  });
}
