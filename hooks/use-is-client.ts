/**
 * useIsClient Hook — 客户端检测 Hook
 * useIsClient Hook — Client-side detection Hook
 *
 * 这个 Hook 用于安全地检测当前代码是否运行在浏览器客户端环境中，避免 Next.js SSR/SSG
 * 期间因访问浏览器 API（如 window、document）而导致的水合不匹配（hydration mismatch）问题。
 * This Hook safely detects whether the current code is running in a browser client environment,
 * preventing hydration mismatch issues caused by accessing browser APIs (window, document, etc.)
 * during Next.js SSR/SSG.
 *
 * 实现原理：
 * Implementation principle:
 *  - 使用 React 18 官方推荐的 `useSyncExternalStore` API
 *    Uses the officially recommended `useSyncExternalStore` API from React 18
 *  - SSR 阶段始终返回 false（getServerSnapshot）
 *    Always returns false during SSR phase (getServerSnapshot)
 *  - 客户端首次渲染后立即切换为 true（getSnapshot）
 *    Switches to true immediately after first client-side render (getSnapshot)
 *
 * 典型场景：
 * Typical use cases:
 *  1. 条件渲染仅在客户端可用的 UI 组件（如钱包连接按钮、第三方广告位）
 *     Conditionally render client-only UI components (wallet connect buttons, third-party ad slots)
 *  2. 避免 SSR 与客户端渲染结果不一致的警告
 *     Avoid SSR/client render mismatch warnings
 *  3. 延迟初始化依赖浏览器环境的库
 *     Lazy-initialize libraries that depend on the browser environment
 */

"use client";

import { useSyncExternalStore } from "react";

/**
 * 外部订阅函数 — 空订阅
 * External subscription function — empty subscription
 *
 * 由于客户端/服务端状态在生命周期内不会发生变化（只有首次渲染时切换一次），
 * 因此不需要真正的订阅/取消订阅逻辑，返回一个空的清理函数即可。
 * Since the client/server state does not change during the lifecycle (only switches
 * once on initial render), no real subscribe/unsubscribe logic is needed.
 * An empty cleanup function is sufficient.
 *
 * @returns 返回空的取消订阅清理函数
 *          Returns an empty unsubscribe cleanup function
 */
const subscribe = () => () => {};

/**
 * 检测当前是否处于客户端环境
 * Detect whether currently in a client-side environment
 *
 * 使用 `useSyncExternalStore` 确保 SSR 与 CSR 水合一致性：
 * Uses `useSyncExternalStore` to ensure SSR and CSR hydration consistency:
 * - 服务端渲染时返回 false，确保与初始 HTML 一致
 *   Returns false during SSR to match the initial HTML output
 * - 客户端首次渲染时也使用 false（避免水合错误），随后立即更新为 true
 *   Uses false on first client render (to avoid hydration errors), then updates to true immediately
 *
 * 与直接使用 `useEffect + useState` 相比，此方式更高效且符合 React 18 并发特性。
 * Compared to the direct `useEffect + useState` approach, this method is more efficient
 * and compatible with React 18 concurrent features.
 *
 * @returns {boolean} 在客户端环境返回 true，服务端 SSR 阶段返回 false
 *                    Returns true in client environment, false during server-side SSR
 *
 * @example
 * ```tsx
 * function WalletButton() {
 *   const isClient = useIsClient();
 *   if (!isClient) return <Skeleton />; // SSR 占位，避免水合错误
 *   return <ConnectWallet />;
 * }
 * ```
 */
export function useIsClient() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
