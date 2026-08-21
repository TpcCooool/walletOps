/**
 * 仪表盘导航配置 — Dashboard Navigation Configuration
 * Dashboard Navigation Configuration
 *
 * 本文件定义了 Web3 合约仪表盘的侧边栏导航结构，按功能分组组织菜单项。
 * 同时提供扁平化导航列表和路径匹配工具函数，用于动态高亮当前激活菜单。
 * This file defines the sidebar navigation structure of the Web3 Contract Dashboard,
 * organizing menu items by functional groups. It also provides a flat navigation list
 * and path matching utility for dynamically highlighting the currently active menu.
 *
 * 主要功能：
 * Primary features:
 *  - 定义导航项类型与分组类型
 *    Define navigation item and group types
 *  - 按 Monitor / Portfolio / System 三大板块组织菜单
 *    Organize menus into three sections: Monitor / Portfolio / System
 *  - 提供扁平化列表用于 O(1) 路径查找
 *    Provide a flat list for O(1) path lookups
 *  - 提供基于当前路径名匹配激活菜单的算法（最长匹配优先）
 *    Provide active menu matching algorithm based on current pathname (longest match first)
 */

import {
  ArrowRightLeft,
  Coins,
  LayoutDashboard,
  Settings,
  ShieldAlert,
  Wallet,
  type LucideIcon,
} from "lucide-react";

/**
 * 导航菜单项类型 — Navigation Menu Item Type
 * Navigation Menu Item Type
 *
 * 表示侧边栏中的单个可点击导航项，包含显示文本、跳转路径和图标组件。
 * Represents a single clickable navigation item in the sidebar, containing display text,
 * target href path, and icon component.
 *
 * 所有字段均为必填，确保导航渲染时不会出现缺失字段的情况。
 * All fields are required to ensure no missing field errors during navigation rendering.
 *
 * @property label - 菜单项显示的文本标签（通常为英文，配合 i18n 使用）
 *                  Display text label of the menu item (typically English, used with i18n)
 * @property href  - 菜单项对应的路由路径，必须以 / 开头（Next.js App Router 格式）
 *                  Route path for the menu item, must start with / (Next.js App Router format)
 * @property icon  - 菜单项的图标组件，使用 lucide-react 的图标类型
 *                  Icon component for the menu item, uses lucide-react icon type
 */
export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

/**
 * 导航分组类型 — Navigation Group Type
 * Navigation Group Type
 *
 * 将多个 NavItem 按业务板块进行分组，侧边栏渲染时会在每组之间添加分隔标题。
 * Groups multiple NavItems by business section. Divider titles are added between groups
 * when rendering the sidebar.
 *
 * 例如：Monitor 组包含总览和授权审批，Portfolio 组包含钱包、代币和交易等。
 * Example: Monitor group includes Overview and Approvals, Portfolio group includes
 * Wallets, Tokens, Transactions, etc.
 *
 * @property group - 分组显示名称（侧边栏标题）
 *                   Group display name (sidebar section title)
 * @property items - 该分组下的所有导航菜单项数组
 *                   Array of all navigation menu items under this group
 */
export type NavGroup = {
  group: string;
  items: NavItem[];
};

/**
 * 仪表盘主导航结构 — Dashboard Main Navigation Structure
 * Dashboard Main Navigation Structure
 *
 * 整个仪表盘侧边栏的完整导航定义，按功能划分为三个分组：
 * Complete navigation definition for the entire dashboard sidebar, divided into
 * three functional groups:
 *
 * 分组说明：
 * Group descriptions:
 *  1. Monitor（监控）     — Overview（总览）、Approvals（授权审批）
 *     Monitor             — Overview, Approvals
 *  2. Portfolio（资产管理）— Wallets（钱包）、Tokens（代币）、Transactions（交易记录）
 *     Portfolio           — Wallets, Tokens, Transactions
 *  3. System（系统）      — Settings（设置）
 *     System              — Settings
 *
 * 如需新增导航菜单项，在此数组对应分组的 items 中追加即可，UI 会自动同步渲染。
 * To add new navigation menu items, simply append them to the `items` of the corresponding
 * group in this array. The UI will automatically render them in sync.
 */
export const dashboardNavigation: NavGroup[] = [
  {
    group: "Monitor",
    items: [
      { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
      { label: "Approvals", href: "/dashboard/approvals", icon: ShieldAlert },
    ],
  },
  {
    group: "Portfolio",
    items: [
      { label: "Wallets", href: "/dashboard/wallets", icon: Wallet },
      { label: "Tokens", href: "/dashboard/tokens", icon: Coins },
      {
        label: "Transactions",
        href: "/dashboard/transactions",
        icon: ArrowRightLeft,
      },
    ],
  },
  {
    group: "System",
    items: [{ label: "Settings", href: "/dashboard/settings", icon: Settings }],
  },
];

/**
 * 扁平化导航项列表 — Flat Navigation Item List
 * Flat Navigation Item List
 *
 * 将 `dashboardNavigation` 的多层分组结构拍平为一维数组，方便按 href 快速查找。
 * Flattens the nested group structure of `dashboardNavigation` into a one-dimensional
 * array for quick href-based lookups.
 *
 * 主要用途：
 * Primary use cases:
 *  - 根据当前 pathname 快速查找对应菜单项（供页眉动态标题使用）
 *    Quickly find the corresponding menu item based on current pathname (for dynamic header title)
 *  - 面包屑导航的路径匹配
 *    Path matching for breadcrumb navigation
 *  - 权限校验时的快速遍历
 *    Quick iteration during permission checks
 *
 * 此数组为 `dashboardNavigation` 的派生数据，修改主结构时会自动同步。
 * This array is derived from `dashboardNavigation` and syncs automatically when
 * the main structure is modified.
 */
export const dashboardNavItems: NavItem[] = dashboardNavigation.flatMap(
  (section) => section.items,
);

/**
 * 根据路径名获取当前激活的导航项
 * Get the currently active navigation item based on pathname
 *
 * 采用【最长匹配优先】策略，确保子路由不会被父路由错误覆盖。
 * Uses the [longest match first] strategy to ensure child routes are not incorrectly
 * overwritten by their parent routes.
 *
 * 匹配规则：
 * Matching rules:
 *  1. 先将所有导航项按 href 长度降序排列（最长路径优先）
 *     Sort all navigation items by href length in descending order (longest path first)
 *  2. 根路由 `/dashboard` 要求精确匹配，避免 /dashboard/* 全部误匹配到根
 *     Root route `/dashboard` requires exact match to prevent all /dashboard/* paths
 *     from incorrectly matching the root
 *  3. 其他路由支持前缀匹配（即 /dashboard/approvals/sub 会匹配到 /dashboard/approvals）
 *     Other routes support prefix matching (e.g. /dashboard/approvals/sub matches /dashboard/approvals)
 *
 * @param pathname - 当前页面的路径名，通常来自 `usePathname()` 或 middleware 的 request.nextUrl.pathname
 *                   Current page pathname, typically from `usePathname()` or request.nextUrl.pathname in middleware
 *
 * @returns 匹配到的 NavItem；如果无匹配项返回 undefined（适用于 404 / 非仪表盘页面）
 *          Matched NavItem; returns undefined if no match (applicable to 404 / non-dashboard pages)
 *
 * @example
 * ```ts
 * getActiveNavItem("/dashboard/approvals");      // → Approvals 项
 * getActiveNavItem("/dashboard/wallets/add");    // → Wallets 项（前缀匹配）
 * getActiveNavItem("/dashboard");                // → Overview 项（精确匹配）
 * getActiveNavItem("/unknown");                  // → undefined
 * ```
 */
export function getActiveNavItem(pathname: string): NavItem | undefined {
  return [...dashboardNavItems]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) =>
      item.href === "/dashboard"
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(`${item.href}/`),
    );
}
