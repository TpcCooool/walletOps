/**
 * DashboardShell — 仪表盘布局外壳组件
 * Dashboard layout shell component
 *
 * 这是整个 WalletOps Console 应用的顶层布局骨架。
 * This is the top-level layout skeleton for the entire WalletOps Console app.
 *
 * 它负责：
 * Responsibilities:
 *  1. 桌面端固定左侧栏 + 移动端抽屉式导航
 *     Desktop fixed sidebar + mobile drawer navigation
 *  2. 顶部 header：页面标题 + 钱包连接按钮
 *     Top header: page title + wallet connect button
 *  3. Supabase 认证状态监听 & 邮件白名单校验
 *     Supabase auth state listener & email allowlist verification
 *  4. 首次加载时从后端拉取 watchlist（已关注的钱包列表）
 *     Load watchlist (watched wallets) from backend on first mount
 *  5. 登出逻辑（Supabase signOut + 服务端 session 清除）
 *     Logout logic (Supabase signOut + server-side session cleanup)
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react"; // lucide 图标库 / Lucide icon library
import { ConnectWalletButton } from "@/components/wallet/connect-wallet-button";
import {
  dashboardNavigation, // 导航配置数组（分组：Monitor / Portfolio / System）
  // Navigation config array (groups: Monitor / Portfolio / System)
  getActiveNavItem, // 根据 pathname 查找当前激活的导航项
  // Find the active nav item by pathname
} from "@/config/navigation";
import { isEmailAllowedByConfig, parseCsv } from "@/lib/auth/allowed-emails";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useWalletStore } from "@/lib/store/use-wallet-store";

// ---------------------------------------------------------------------------
// 客户端邮件白名单解析（模块级别，只解析一次）
// Client-side email allowlist parsing (module-level, parsed once)
// 从环境变量读取逗号分隔的允许邮箱列表和允许域名列表
// Read comma-separated allowed emails and allowed domains from env vars
// ---------------------------------------------------------------------------
const clientAllowedEmails = parseCsv(process.env.NEXT_PUBLIC_ALLOWED_EMAILS);
const clientAllowedDomains = parseCsv(
  process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS,
);

/**
 * 客户端邮件白名单校验
 * Client-side email allowlist check
 *
 * 当两个列表都为空时，默认放行所有邮箱；
 * When both lists are empty, all emails are allowed by default;
 * 否则检查邮箱是否在白名单中，或邮箱域名是否在允许域名列表中。
 * otherwise checks if the email is in the allowlist, or its domain is in the allowed domains.
 */
function isEmailAllowedOnClient(email: string) {
  return isEmailAllowedByConfig({
    email,
    allowedEmails: clientAllowedEmails,
    allowedDomains: clientAllowedDomains,
  });
}

/**
 * SidebarNav — 侧边栏导航菜单子组件
 * SidebarNav — sidebar navigation menu sub-component
 *
 * 渲染分组导航链接，高亮当前路由对应的项。
 * Renders grouped navigation links, highlighting the item matching the current route.
 *
 * 功能细节：
 * Feature details:
 *  - 按分组渲染导航链接（如 Monitor / Portfolio / System）
 *    Renders navigation links by groups (e.g. Monitor / Portfolio / System)
 *  - 根据 pathname 计算激活状态，特殊处理 /dashboard（精确匹配才激活，避免影子路由）
 *    Calculates active state based on pathname, with special handling for
 *    /dashboard (only active on exact match, avoids shadowing sub-routes)
 *  - 激活项显示蓝色背景 + 白色文字，悬停时背景加深
 *    Active items show blue bg + white text, bg deepens on hover
 *
 * @param {Object} props - 组件属性对象 / Component props object
 * @param {string} props.pathname - 当前页面路径 / Current page pathname
 * @param {Function} [props.onNavigate] - 导航后的回调（移动端关闭抽屉用）
 *                                         Callback after navigation (for closing mobile drawer)
 */
function SidebarNav({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="space-y-6">
      {/* 遍历导航分组（Monitor / Portfolio / System）*/}
      {/* Iterate over navigation groups (Monitor / Portfolio / System) */}
      {dashboardNavigation.map((section) => (
        <div key={section.group}>
          {/* 分组标题（如 "Monitor"、"Portfolio"） */}
          {/* Group title (e.g. "Monitor", "Portfolio") */}
          <p className="px-3 text-xs font-semibold uppercase tracking-wider text-foreground/40">
            {section.group}
          </p>
          <div className="mt-2 space-y-1">
            {/* 遍历该分组下的每个导航项 */}
            {/* Iterate over each nav item within this group */}
            {section.items.map((item) => {
              // 判断是否为当前激活的路由
              // Determine if this is the currently active route
              // 特殊处理 /dashboard：只在精确匹配时激活，避免它吞掉所有子路由
              // Special case for /dashboard: only active on exact match,
              // so it doesn't shadow sub-routes like /dashboard/approvals
              const isActive =
                item.href === "/dashboard"
                  ? pathname === item.href
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={[
                    // 基础样式：flex 布局、圆角、过渡动画
                    // Base styles: flex layout, rounded corners, transition
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition",
                    isActive
                      ? // 激活态：蓝色背景、白色文字
                        // Active state: blue background, white text
                        "bg-[#1d4ed8] text-white"
                      : // 非激活态：半透明文字、悬停时加深背景
                        // Inactive state: semi-transparent text, darker bg on hover
                        "text-foreground/70 hover:bg-black/[0.04] hover:text-foreground dark:hover:bg-white/[0.06]",
                  ].join(" ")}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

/**
 * DashboardShell — 仪表盘外壳主组件（导出）
 * DashboardShell — main dashboard shell component (exported)
 *
 * 包裹所有 /dashboard/* 页面，提供统一的侧边栏、header、认证逻辑。
 * Wraps all /dashboard/* pages, providing a unified sidebar, header, and auth logic.
 *
 * 核心功能模块：
 * Core feature modules:
 *  1. 布局系统：桌面端固定左侧栏 + 移动端抽屉式导航
 *     Layout system: desktop fixed sidebar + mobile drawer navigation
 *  2. 顶部 Header：动态页面标题 + 钱包连接按钮
 *     Top Header: dynamic page title + wallet connect button
 *  3. Supabase 认证状态监听 + 邮件白名单校验
 *     Supabase auth state listener + email allowlist verification
 *  4. 首次加载从后端拉取 watchlist（关注钱包列表）
 *     Pull watchlist (watched wallets) from backend on first mount
 *  5. 登出逻辑（Supabase signOut + 服务端 session 清除）
 *     Logout logic (Supabase signOut + server-side session cleanup)
 *
 * 渲染流程：
 * Render flow:
 *  - 桌面端(≥lg)：侧边栏 fixed w-64 固定左侧，主内容区 lg:pl-64 偏移
 *    Desktop(≥lg): sidebar fixed w-64 pinned on left, main content offset by lg:pl-64
 *  - 移动端(<lg)：侧边栏隐藏，汉堡菜单打开抽屉 + 遮罩层（点击关闭）
 *    Mobile(<lg): sidebar hidden, hamburger opens drawer + backdrop (click to close)
 *
 * @param {Object} props - 组件属性对象 / Component props object
 * @param {React.ReactNode} props.children - 页面内容（被包裹的子页面 JSX）
 *                                            Page content (wrapped child page JSX)
 */
export function DashboardShell({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // --- 路由 Hook / Routing hooks ---
  const pathname = usePathname(); // 当前 URL 路径 / Current URL path
  const router = useRouter();     // Next.js 路由器（用于跳转/刷新）/ Next.js router (for navigation/refresh)

  // --- 本地状态 / Local state ---
  const [userEmail, setUserEmail] = useState<string>("");       // 当前登录用户邮箱 / Current logged-in user email
  const [isLoggingOut, setIsLoggingOut] = useState(false);      // 登出中标志（禁用按钮）/ Logging out flag (disables button)
  const [mobileNavOpen, setMobileNavOpen] = useState(false);    // 移动端导航抽屉是否打开 / Whether mobile nav drawer is open

  // --- Zustand 钱包 store / Zustand wallet store ---
  // loadWallets: 从后端 API 加载关注的钱包列表
  // loadWallets: fetch watched wallets from backend API
  // clearWallets: 清空本地钱包列表（登出/切换用户时）
  // clearWallets: clear local wallet list (on logout / user switch)
  // hasLoaded: 标记是否已经加载过一次（防止重复请求）
  // hasLoaded: flag indicating whether wallets have been loaded once (prevents duplicate requests)
  const { loadWallets, clearWallets, hasLoaded } = useWalletStore();

  // --- 检测 Supabase 是否已配置 / Check if Supabase is configured ---
  // 如果没有配置 Supabase 环境变量，认证相关逻辑会被跳过
  // If Supabase env vars are not set, auth-related logic is skipped
  const isSupabaseConfigured = useMemo(
    () =>
      Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL &&
          (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
            process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
      ),
    [], // 空依赖：环境变量在构建时确定，不会变化 / Empty deps: env vars are build-time constants
  );

  // 根据当前路径匹配导航项，获取页面标题（兜底为 "Dashboard"）
  // Match the current path to a nav item to get the page title (fallback: "Dashboard")
  const pageTitle = getActiveNavItem(pathname)?.label ?? "Dashboard";

  // -------------------------------------------------------------------------
  // Effect 1: Supabase 认证状态监听
  // Effect 1: Supabase auth state listener
  //
  // 职责：
  // Responsibilities:
  //  a) 组件挂载时获取当前 session，设置 userEmail
  //     On mount, fetch current session and set userEmail
  //  b) 订阅认证状态变化（登录/登出/token 刷新）
  //     Subscribe to auth state changes (sign-in / sign-out / token refresh)
  //  c) 如果用户邮箱不在白名单中，强制登出并跳转到 /login
  //     If user email is not in the allowlist, force sign-out and redirect to /login
  // -------------------------------------------------------------------------
  useEffect(() => {
    // Supabase 未配置则跳过
    // Skip if Supabase is not configured
    if (!isSupabaseConfigured) {
      return;
    }

    const supabase = createSupabaseBrowserClient();

    // (a) 获取当前 session / Fetch current session
    void supabase.auth.getSession().then(({ data }) => {
      const email = data.session?.user?.email || "";
      setUserEmail(email);
    });

    // (b) 监听认证状态变化 / Listen for auth state changes
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const email = session?.user?.email || "";
      setUserEmail(email);

      if (!email) {
        // 用户已登出，清空本地钱包数据
        // User signed out — clear local wallet data
        clearWallets();
      } else if (!isEmailAllowedOnClient(email)) {
        // (c) 邮箱不在白名单 → 强制登出 + 跳转到错误页
        // Email not in allowlist → force sign-out + redirect to error page
        void supabase.auth.signOut().finally(() => {
          clearWallets();
          router.replace("/login?error=email_not_allowed");
        });
      }
    });

    // 组件卸载时取消订阅，防止内存泄漏
    // Unsubscribe on unmount to prevent memory leaks
    return () => {
      data.subscription.unsubscribe();
    };
  }, [clearWallets, isSupabaseConfigured, router]);

  // -------------------------------------------------------------------------
  // Effect 2: 首次加载钱包列表
  // Effect 2: Load wallet list on first mount
  //
  // 只在 Supabase 已配置且尚未加载过的情况下触发一次
  // Only fires once when Supabase is configured and wallets haven't been loaded yet
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!isSupabaseConfigured || hasLoaded) {
      return;
    }
    void loadWallets();
  }, [hasLoaded, isSupabaseConfigured, loadWallets]);

  // -------------------------------------------------------------------------
  // handleLogout — 登出处理函数
  // handleLogout — logout handler
  //
  // 流程：
  // Flow:
  //  1. 如果 Supabase 已配置，先调 Supabase signOut 清除客户端 token
  //     If Supabase is configured, call Supabase signOut to clear client-side token
  //  2. 调用 /api/auth/logout 清除服务端 session cookie
  //     Call /api/auth/logout to clear server-side session cookie
  //  3. 清空 Zustand 钱包 store
  //     Clear Zustand wallet store
  //  4. 跳转到 /login 页面并刷新路由缓存
  //     Navigate to /login and refresh the router cache
  // -------------------------------------------------------------------------
  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      // Step 1: Supabase 客户端登出 / Supabase client sign-out
      if (isSupabaseConfigured) {
        const supabase = createSupabaseBrowserClient();
        await supabase.auth.signOut();
      }
      // Step 2: 服务端 session 清除 / Server-side session cleanup
      await fetch("/api/auth/logout", { method: "POST" });
      // Step 3: 清空本地钱包数据 / Clear local wallet data
      clearWallets();
      // Step 4: 跳转到登录页并刷新 / Navigate to login page and refresh
      router.replace("/login");
      router.refresh();
    } finally {
      // 无论成功失败都重置 loading 状态
      // Reset loading state regardless of success or failure
      setIsLoggingOut(false);
    }
  };

  // -------------------------------------------------------------------------
  // sidebarBody — 侧边栏内容（桌面端和移动端复用同一套 JSX）
  // sidebarBody — sidebar content (shared JSX between desktop and mobile)
  //
  // 结构：品牌 Logo → 导航菜单（可滚动）→ 底部用户信息 + 登出按钮
  // Structure: Brand logo → nav menu (scrollable) → bottom user info + sign-out button
  // -------------------------------------------------------------------------
  const sidebarBody = (
    <div className="flex h-full flex-col">
      {/* 品牌标识 / Brand logo */}
      <Link
        href="/dashboard"
        onClick={() => setMobileNavOpen(false)}
        className="block px-2 text-lg font-semibold text-[#1d4ed8] dark:text-[#3b82f6]"
      >
        WalletOps Console
      </Link>

      {/* 导航菜单区域（flex-1 填充剩余空间，overflow-y-auto 允许内容过多时滚动） */}
      {/* Navigation area (flex-1 fills remaining space, overflow-y-auto enables scrolling) */}
      <div className="mt-8 flex-1 overflow-y-auto">
        <SidebarNav
          pathname={pathname}
          onNavigate={() => setMobileNavOpen(false)}
        />
      </div>

      {/* 底部区域：用户邮箱 + 登出按钮，用分隔线与导航区分开 */}
      {/* Bottom section: user email + sign-out button, separated by a divider */}
      <div className="mt-4 border-t border-black/10 pt-4 dark:border-white/10">
        {/* 显示当前用户邮箱（如果已登录） */}
        {/* Show current user email (if logged in) */}
        {userEmail ? (
          <p className="mb-2 truncate px-3 text-xs text-foreground/60">
            {userEmail}
          </p>
        ) : null}

        {/* 登出按钮：登出过程中禁用，显示 "Signing out..." */}
        {/* Sign-out button: disabled while logging out, shows "Signing out..." */}
        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-foreground/70 transition hover:bg-black/[0.04] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60 dark:hover:bg-white/[0.06]"
        >
          <LogOut className="h-4 w-4" />
          {isLoggingOut ? "Signing out..." : "Sign out"}
        </button>
      </div>
    </div>
  );

  // -------------------------------------------------------------------------
  // 渲染：整体页面布局
  // Render: overall page layout
  //
  // 整体采用左侧栏 + 右侧主内容区的经典 Dashboard 布局：
  // Classic dashboard layout with left sidebar + right main content area:
  //  - 桌面端(≥lg)：侧边栏固定在左侧（fixed, w-64），主内容区左偏移 64（lg:pl-64）
  //    Desktop(≥lg): sidebar fixed on the left (fixed, w-64), main content offset (lg:pl-64)
  //  - 移动端(<lg)：侧边栏隐藏，通过汉堡菜单按钮打开抽屉式导航
  //    Mobile(<lg): sidebar hidden, opened via hamburger menu button as a drawer
  // -------------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-[#f7f8fa] text-[#111827] dark:bg-[#0b0f14] dark:text-[#f8fafc]">

      {/* ===== 桌面端侧边栏 / Desktop sidebar ===== */}
      {/* fixed 定位，占满屏幕高度，宽度 w-64(256px)，lg 以上才显示 */}
      {/* Fixed positioning, full screen height, width w-64(256px), visible only on lg+ */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-black/10 bg-white px-4 py-5 dark:border-white/10 dark:bg-[#0f151d] lg:block">
        {sidebarBody}
      </aside>

      {/* ===== 移动端导航抽屉 / Mobile navigation drawer ===== */}
      {/* 仅在 mobileNavOpen 为 true 时渲染，lg 以上自动隐藏 */}
      {/* Only rendered when mobileNavOpen is true, auto-hidden on lg+ */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          {/* 半透明遮罩层：点击关闭抽屉 */}
          {/* Semi-transparent backdrop: click to close drawer */}
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          {/* 抽屉面板：与桌面端侧边栏样式一致，额外加了阴影 */}
          {/* Drawer panel: same style as desktop sidebar, with added shadow */}
          <aside className="absolute inset-y-0 left-0 w-64 border-r border-black/10 bg-white px-4 py-5 shadow-xl dark:border-white/10 dark:bg-[#0f151d]">
            {/* 关闭按钮（X 图标），固定在右上角 */}
            {/* Close button (X icon), positioned at top-right */}
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-3 top-3 rounded-md p-1.5 text-foreground/60 transition hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarBody}
          </aside>
        </div>
      ) : null}

      {/* ===== 主内容区：header + main ===== */}
      {/* lg:pl-64 使主内容区为桌面端侧边栏留出空间 */}
      {/* lg:pl-64 offsets main content to make room for the desktop sidebar */}
      <div className="lg:pl-64">

        {/* ----- 顶部 Header / Top header ----- */}
        {/* sticky 吸顶、半透明背景 + 模糊效果（backdrop-blur） */}
        {/* Sticky top, semi-transparent background + backdrop blur */}
        <header className="sticky top-0 z-10 border-b border-black/10 bg-white/90 px-4 py-3 backdrop-blur dark:border-white/10 dark:bg-[#0f151d]/90 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {/* 移动端汉堡菜单按钮（lg 以上隐藏） */}
              {/* Mobile hamburger menu button (hidden on lg+) */}
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="rounded-md p-2 text-foreground/70 transition hover:bg-black/[0.04] dark:hover:bg-white/[0.06] lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              {/* 页面标题：根据当前路由动态显示（如 "Approvals"、"Wallets"） */}
              {/* Page title: dynamically shown based on current route (e.g. "Approvals", "Wallets") */}
              <h1 className="text-lg font-semibold">{pageTitle}</h1>
            </div>
            {/* 钱包连接按钮（RainbowKit / wagmi） */}
            {/* Wallet connect button (RainbowKit / wagmi) */}
            <ConnectWalletButton />
          </div>
        </header>

        {/* ----- 页面主内容区域 / Main page content area ----- */}
        {/* 限制最大宽度 max-w-7xl，水平居中，响应式内边距 */}
        {/* Constrained to max-w-7xl, horizontally centered, responsive padding */}
        <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
