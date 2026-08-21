/**
 * dashboard home — 仪表盘首页
 * dashboard home — dashboard home page
 *
 * 仪表盘主入口页面（/dashboard），展示钱包资产总览和 ERC20 授权风险监控介绍。
 * Main dashboard entry page (/dashboard), displaying wallet asset overview and ERC20 approval risk monitoring introduction.
 * 主要内容：
 * Main content:
 *  1. 页面头部：显示项目名称、简介和技术栈说明
 *     Page header: displays project name, description and tech stack info
 *  2. 钱包总览组件：展示监控钱包的关键指标卡片
 *     Wallet overview component: displays key metric cards for monitored wallets
 *
 * 用户访问应用根路径时会从此页面开始浏览。
 * Users start browsing from this page when visiting the app root path.
 */

import { PageHeader } from "@/components/ui/page-header";
import { WalletOverview } from "@/components/wallet/wallet-overview";

/**
 * DashboardPage — 仪表盘首页组件
 * DashboardPage — dashboard home page component
 *
 * 渲染仪表盘首页内容：包含带有项目描述的页头和
 * 钱包总览组件，为用户提供整体资产和授权风险的快速概览。
 * Renders dashboard home page content: includes a page header with project description
 * and wallet overview component, providing users with a quick overview of overall assets and approval risks.
 */
export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title="WalletOps Console"
        description="ERC20 Approval Risk Monitor — scan watched wallets for risky allowances, then revoke on-chain. Built on wagmi · viem · RainbowKit."
      />

      <WalletOverview />
    </div>
  );
}
