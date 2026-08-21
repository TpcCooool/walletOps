/**
 * root layout — 根布局组件
 * root layout — root layout component
 *
 * 这是整个 Next.js 应用的根布局文件，定义了所有页面共享的基础 HTML 结构和全局样式。
 * This is the root layout file of the entire Next.js application, defining the base HTML structure
 * and global styles shared by all pages.
 * 主要职责：
 * Main responsibilities:
 *  1. 设置应用级元数据（标题、描述），用于 SEO 和浏览器标签显示
 *     Set application-level metadata (title, description) for SEO and browser tab display
 *  2. 包裹全局 Provider（Wagmi、RainbowKit、React Query）
 *     Wrap global Providers (Wagmi, RainbowKit, React Query)
 *  3. 配置 HTML 语言、字体抗锯齿和全局 CSS 类名
 *     Configure HTML language, font anti-aliasing and global CSS class names
 *
 * 所有页面路由的内容都会作为 children 传入此布局中渲染。
 * All page route content will be rendered as children passed into this layout.
 */

import type { Metadata } from "next";
import { Providers } from "@/app/providers";
import "./globals.css";

/**
 * 应用元数据 — 全局 SEO 配置
 * Application metadata — global SEO configuration
 *
 * 定义浏览器标签页标题和页面描述，会被 Next.js 自动注入到 <head> 中。
 * Defines the browser tab title and page description, automatically injected into <head> by Next.js.
 */
export const metadata: Metadata = {
  title: "WalletOps Console",
  description: "Multi-wallet assets and contract operations management tool.",
};

/**
 * RootLayout — 根布局函数组件
 * RootLayout — root layout function component
 *
 * 渲染最外层的 HTML 文档结构，设置语言属性和全局类名，
 * 并将所有子页面包裹在 Web3 Provider 上下文中。
 * Renders the outermost HTML document structure, sets language attributes and global class names,
 * and wraps all sub-pages within the Web3 Provider context.
 *
 * @param children - 子页面节点，由 Next.js 路由系统自动传入
 * @param children - child page nodes, automatically passed in by the Next.js routing system
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-background text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
