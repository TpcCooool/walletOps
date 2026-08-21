/**
 * dashboard layout — 仪表盘路由组布局
 * dashboard layout — dashboard route group layout
 *
 * dashboard 路由组的共享布局，为所有 /dashboard/* 子页面提供统一的外壳样式。
 * Shared layout for the dashboard route group, providing a unified shell for all /dashboard/* sub-pages.
 * 主要职责：
 * Main responsibilities:
 *  1. 将所有仪表盘子页面包裹在 DashboardShell 组件中
 *     Wrap all dashboard sub-pages within the DashboardShell component
 *  2. 提供侧边栏导航、顶部栏等仪表盘通用 UI 结构（由 DashboardShell 实现）
 *     Provide common dashboard UI structures like sidebar navigation, top bar, etc. (implemented by DashboardShell)
 *
 * 该布局通过 Next.js 路由组 (dashboard) 与 /login 等非认证页面隔离。
 * This layout is isolated from non-authenticated pages like /login through the Next.js route group (dashboard).
 */

import { DashboardShell } from "@/components/layout/dashboard-shell";

/**
 * DashboardLayout — 仪表盘布局组件
 * DashboardLayout — dashboard layout component
 *
 * 将所有仪表盘子页面内容包裹在 DashboardShell 外壳组件中，
 * 确保每个子页面都拥有一致的导航栏、侧边栏和整体布局结构。
 * Wraps all dashboard sub-page content inside the DashboardShell component,
 * ensuring every sub-page has a consistent navigation bar, sidebar and overall layout structure.
 *
 * @param children - 仪表盘子页面（page.tsx 等）渲染出的内容
 * @param children - content rendered by dashboard sub-pages (page.tsx etc.)
 */
export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <DashboardShell>{children}</DashboardShell>;
}
