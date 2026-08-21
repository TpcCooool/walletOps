/**
 * home page — 首页路由
 * home page — home page route
 *
 * 应用根路径 "/" 的入口页面，作为重定向入口将用户引导至主仪表盘。
 * Entry page for the application root path "/", acting as a redirect entry to guide users to the main dashboard.
 * 主要用途：
 * Main purposes:
 *  1. 访问根路径时自动跳转到 "/dashboard" 仪表盘页面
 *     Automatically redirect to the "/dashboard" page when visiting the root path
 *  2. 避免在根路径渲染空页面或重复内容
 *     Avoid rendering empty pages or duplicate content at the root path
 *
 * 使用 Next.js 的服务端 redirect 函数实现 307 临时重定向。
 * Implements 307 temporary redirect using Next.js server-side redirect function.
 */

import { redirect } from "next/navigation";

/**
 * Home — 首页组件
 * Home — home page component
 *
 * 执行服务端重定向，将访问根路径 "/" 的用户直接导航至仪表盘页面 "/dashboard"。
 * Performs server-side redirect, navigating users visiting the root path "/" directly to the dashboard page "/dashboard".
 * 该组件不渲染任何 UI 内容，调用 redirect 后会立即终止渲染。
 * This component renders no UI content and immediately terminates rendering after calling redirect.
 */
export default function Home() {
  redirect("/dashboard");
}
