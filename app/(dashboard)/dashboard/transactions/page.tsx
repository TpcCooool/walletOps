/**
 * transactions page — 交易历史页面
 * transactions page — transaction history page
 *
 * 聚合展示所有监控钱包的近期链上交易活动记录，类似 DeBank 的历史时间线功能。
 * Aggregates and displays recent on-chain transaction activity records for all watched wallets, similar to DeBank's history timeline feature.
 * 主要内容：
 * Main content:
 *  1. 跨钱包合并交易历史，按时间倒序呈现
 *     Cross-wallet merged transaction history, presented in reverse chronological order
 *  2. 展示交易类型、金额、交易对手方等关键信息
 *     Shows key info like transaction type, amount, counterparty, etc.
 *  3. 关联交易哈希直达区块链浏览器
 *     Links transaction hash directly to block explorer
 *
 * 具体交易数据的获取和渲染逻辑由 AggregatedTransactions 组件实现。
 * The actual transaction data fetching and rendering logic is implemented by the AggregatedTransactions component.
 */

import { PageHeader } from "@/components/ui/page-header";
import { AggregatedTransactions } from "@/components/wallet/aggregated-transactions";

/**
 * TransactionsPage — 交易历史页面组件
 * TransactionsPage — transaction history page component
 *
 * 组合页面头部和交易聚合组件，
 * 为用户提供所有监控钱包的链上活动统一视图。
 * Composes the page header and aggregated transactions component,
 * providing users with a unified view of on-chain activity for all watched wallets.
 */
export default function TransactionsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Activity"
        title="Transaction History"
        description="Review recent on-chain activity across watched wallets, similar to a DeBank history feed."
      />
      <AggregatedTransactions />
    </div>
  );
}
