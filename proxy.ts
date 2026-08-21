/**
 * 路由代理中间件 — Route Proxy Middleware
 * Route Proxy Middleware
 *
 * Next.js Middleware 入口文件，负责全站的路由级认证与访问控制。
 * 支持两种认证模式：本地管理员会话（local admin session）和 Supabase 用户认证。
 * Next.js Middleware entry file, responsible for route-level authentication and
 * access control across the entire site. Supports two auth modes: local admin session
 * and Supabase user authentication.
 *
 * 路由守卫处理逻辑：
 * Route guard handling logic:
 *  1. 本地管理员登录 → 最高优先级，直通所有仪表盘路由
 *     Local admin login → Highest priority, grants direct access to all dashboard routes
 *  2. 未配置 Supabase 环境 → 跳过认证，进入开发直通模式
 *     Supabase env not configured → Skip auth, enter development pass-through mode
 *  3. Supabase 已配置 → 通过 session 刷新 + 用户校验实现标准认证流程
 *     Supabase configured → Standard auth flow via session refresh + user validation
 *  4. 邮箱白名单校验 → 不在允许列表的用户会被强制登出并跳转错误页
 *     Email whitelist check → Users not in the allowed list are forcefully signed out
 *     and redirected to an error page
 *
 * 重定向规则汇总：
 * Redirect rules summary:
 *  - 已登录用户访问 /login 或 / → 跳转 /dashboard
 *    Logged-in users accessing /login or / → Redirect to /dashboard
 *  - 未登录用户访问 /dashboard/* → 跳转 /login（附带 next 参数）
 *    Unauthenticated users accessing /dashboard/* → Redirect to /login (with next param)
 *  - 邮箱不在白名单 → 跳转 /login?error=email_not_allowed
 *    Email not in whitelist → Redirect to /login?error=email_not_allowed
 */

import { NextResponse, type NextRequest } from "next/server";
import { hasLocalAdminSession } from "@/lib/auth/local-admin";
import { hasSupabaseEnv, isEmailAllowed } from "@/lib/supabase/env";
import { updateSupabaseSession } from "@/lib/supabase/middleware";

/**
 * 构建登录页重定向 URL — Build login page redirect URL
 * Build login page redirect URL
 *
 * 将未登录用户跳转到登录页时，会在 query 中携带 `next` 参数，
 * 记录用户原本想访问的路径，以便登录成功后自动回到该页面（深链接恢复）。
 * When redirecting unauthenticated users to the login page, a `next` query parameter
 * is appended to record the originally intended path. After a successful login,
 * the user can be automatically redirected back to this page (deep-link restoration).
 *
 * 构造流程：
 * Construction process:
 *  1. 基于当前请求 URL 创建 /login 的绝对路径
 *     Create an absolute /login path based on the current request URL
 *  2. 拼接 pathname + search 作为 next 参数值（保留 query string）
 *     Concatenate pathname + search as the next parameter value (preserving query string)
 *  3. 编码后写入 URL searchParams
 *     URL-encode and write to URL searchParams
 *
 * @param request - 当前的 NextRequest 对象，用于获取原始 URL 和目标 pathname/search
 *                  Current NextRequest object, used to obtain the original URL and target pathname/search
 *
 * @returns 包含 `next` 回跳参数的登录页 URL 对象
 *          Login page URL object containing the `next` redirect-back parameter
 *
 * @example
 * 用户访问 /dashboard/wallets?id=1 被拦截时，返回：
 * When user access to /dashboard/wallets?id=1 is intercepted, returns:
 *   https://app.example.com/login?next=%2Fdashboard%2Fwallets%3Fid%3D1
 */
function buildLoginRedirectUrl(request: NextRequest) {
  const target = new URL("/login", request.url);
  const nextPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  target.searchParams.set("next", nextPath);
  return target;
}

/**
 * 中间件主函数 — 路由代理与认证守卫
 * Middleware main function — Route proxy and authentication guard
 * Middleware main function — Route proxy and authentication guard
 *
 * 作为 Next.js Middleware 的核心入口，处理匹配路由（`/`、`/login`、`/dashboard/:path*`）的所有请求。
 * 采用分层认证策略，优先级从高到低依次判断：
 * Acts as the core entry point of Next.js Middleware, handling all requests for matched routes
 * (`/`, `/login`, `/dashboard/:path*`). Uses a layered authentication strategy,
 * checked in order of priority (highest → lowest):
 *
 * 优先级顺序：
 * Priority order:
 *  1. 本地管理员 Session（本地开发或快速部署场景，无需 Supabase）
 *     Local admin Session (for local development or quick deployment without Supabase)
 *  2. Supabase 环境变量检测（未配置则跳过认证，直接放行）
 *     Supabase env detection (if unconfigured, skip auth and let all requests through)
 *  3. Supabase Session 刷新与用户获取
 *     Supabase Session refresh and user fetch
 *  4. 邮箱白名单准入校验
 *     Email whitelist admission check
 *  5. 路由级登录态校验（dashboard 需登录、login 页已登录则跳转）
 *     Route-level login status check (dashboard requires login, login page redirects if already logged in)
 *
 * @param request - NextRequest 中间件请求对象，包含 pathname、cookies、URL 等信息
 *                  NextRequest middleware request object, containing pathname, cookies, URL, etc.
 *
 * @returns NextResponse 响应对象，可能是：
 *          NextResponse object, which can be:
 *          - NextResponse.next()    → 放行，继续后续处理
 *                                      Pass through, continue to subsequent handlers
 *          - NextResponse.redirect() → 307/308 重定向到登录页或仪表盘
 *                                      307/308 redirect to login or dashboard
 *          - response               → 携带更新后 auth cookie 的响应（session 已刷新）
 *                                      Response with updated auth cookies (session refreshed)
 */
export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isDashboardRoute = pathname.startsWith("/dashboard");
  const isLoginRoute = pathname === "/login";
  const isHomeRoute = pathname === "/";
  const hasLocalSession = hasLocalAdminSession(request);

  if (hasLocalSession) {
    if (isLoginRoute || isHomeRoute) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    return NextResponse.next();
  }

  if (!hasSupabaseEnv()) {
    return NextResponse.next();
  }

  const { response, supabase } = await updateSupabaseSession(request);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user?.email && !isEmailAllowed(user.email)) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=email_not_allowed", request.url));
  }

  if (isDashboardRoute && !user) {
    return NextResponse.redirect(buildLoginRedirectUrl(request));
  }

  if ((isLoginRoute || isHomeRoute) && user) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return response;
}

/**
 * Middleware 路由匹配配置 — Middleware route matcher configuration
 * Middleware route matcher configuration
 *
 * 指定本中间件需要拦截的路径集合。只有匹配到的路由才会经过 `proxy` 函数处理，
 * 其余路由（如 /api/*、静态资源、_next/* 等）会被自动跳过，减少不必要的执行开销。
 * Specifies the set of paths intercepted by this middleware. Only matched routes will be
 * processed by the `proxy` function; all other routes (e.g. /api/*, static assets,
 * _next/*, etc.) are automatically skipped to reduce unnecessary execution overhead.
 *
 * 匹配规则说明：
 * Matcher rules description:
 *  - `/`                    → 首页（入口页，可能根据登录态跳转）
 *                              Home page (entry page, may redirect based on login status)
 *  - `/login`               → 登录页（已登录用户访问需跳转）
 *                              Login page (redirect if user already logged in)
 *  - `/dashboard/:path*`    → 仪表盘及其所有子路由（必须登录才能访问）
 *                              Dashboard and all its sub-routes (must be logged in)
 *
 * 注意：matcher 中未列出的路径不会触发此中间件，修改路由结构时需同步更新此配置。
 * Note: Paths not listed in the matcher will NOT trigger this middleware. When modifying
 * the routing structure, update this configuration in sync.
 */
export const config = {
  matcher: ["/", "/login", "/dashboard/:path*"],
};
