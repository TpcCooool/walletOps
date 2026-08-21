/**
 * WalletOverview — 钱包概览仪表盘组件
 * WalletOverview — wallet overview dashboard component
 *
 * 仪表盘首页（/dashboard）的核心内容组件，汇总展示钱包监控的关键数据、网络状态、审批风险入口和快捷操作。
 * Core content component for the dashboard homepage (/dashboard),
 * summarizing key wallet monitoring data, network status,
 * approval risk entry, and quick actions.
 *
 * 主要用途：
 * Primarily used for:
 *  1. 展示网络状态概览：跟踪钱包数、当前连接链、最新区块号、Gas 价格
 *     Displaying network status overview: tracked wallet count,
 *     currently connected chain, latest block number, gas price
 *  2. 审批风险监控（核心功能）的醒目入口卡片
 *     Prominent entry card for Approval Risk Monitor (core feature)
 *  3. 快捷导航入口：管理关注钱包列表、查看代币组合
 *     Quick navigation entries: manage watchlist, view token portfolio
 *  4. 内嵌 QuickTransfer 组件提供快速转账功能
 *     Embeds QuickTransfer component for quick transfer functionality
 */

"use client";

import { useWalletStore } from "@/lib/store/use-wallet-store";
import { useIsClient } from "@/hooks/use-is-client";
import { useBlockNumber, useGasPrice, useAccount } from "wagmi";
import { formatGwei } from "viem";
import { Wallet, Activity, Database, Zap, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { QuickTransfer } from "@/components/wallet/quick-transfer";

/**
 * WalletOverview 渲染函数 — 钱包概览组件渲染
 * WalletOverview render function — wallet overview component rendering
 *
 * 仪表盘首页主组件，内容布局从上到下分为四个区域：
 * Dashboard homepage main component, content layout divided into four areas from top to bottom:
 *
 *  区域 1：网络状态卡片组（4 列 Grid，响应式：手机 1 列 / 平板 2 列 / 桌面 4 列）
 *  Area 1: Network status card group (4-column Grid, responsive:
 *          1 col mobile / 2 col tablet / 4 col desktop)
 *   - 跟踪钱包数：从 Zustand store 读取 wallets.length
 *     Tracked Wallets: reads wallets.length from Zustand store
 *   - 当前网络：从 wagmi useAccount 获取 chain，带绿/灰状态指示灯
 *     Current Network: gets chain from wagmi useAccount,
 *     with green/gray status indicator dot
 *   - 最新区块：useBlockNumber hook 实时获取
 *     Latest Block: fetched in real-time via useBlockNumber hook
 *   - Gas 价格：useGasPrice hook 获取，formatGwei 转换，保留 1 位小数
 *     Gas Price: fetched via useGasPrice hook, converted with formatGwei,
 *     1 decimal place
 *
 *  区域 2：审批风险监控 Hero 卡片（红色渐变突出视觉重点）
 *  Area 2: Approval Risk Monitor Hero card (red gradient highlights visual focus)
 *   - 跳转目标：/dashboard/approvals 审批管理页
 *     Navigation target: /dashboard/approvals approval management page
 *   - 功能说明：扫描 ERC20 无限授权、标记高风险 spender、一键撤销（approve(spender, 0)）
 *     Feature description: scans ERC20 unlimited approvals,
 *     flags high-risk spenders, one-click revoke (approve(spender, 0))
 *
 *  区域 3：快捷操作卡片组（2 列 Grid）
 *  Area 3: Quick action card group (2-column Grid)
 *   - 管理关注列表（/dashboard/wallets）
 *     Manage Watchlist (/dashboard/wallets)
 *   - 代币组合（/dashboard/tokens）
 *     Token Portfolio (/dashboard/tokens)
 *
 *  区域 4：QuickTransfer 快速转账组件
 *  Area 4: QuickTransfer component
 *
 *  SSR 处理：组件挂载前（!isClient）返回 null，避免 wagmi hooks 在服务端执行
 *  SSR handling: returns null before component mounts (!isClient),
 *  prevents wagmi hooks from executing on server side
 */
export function WalletOverview() {
  const isClient = useIsClient();
  const { wallets } = useWalletStore();
  
  // Get chain status
  const { chain } = useAccount();
  const { data: blockNumber } = useBlockNumber({ query: { enabled: isClient } });
  const { data: gasPrice } = useGasPrice({ query: { enabled: isClient } });

  const networkName = chain?.name || "No Network Connected";

  if (!isClient) return null;

  return (
    <div className="space-y-6">
      {/* Network Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Wallet className="h-4 w-4" />
            Tracked Wallets
          </div>
          <div className="mt-3 text-3xl font-bold">{wallets.length}</div>
        </div>
        
        <div className="rounded-xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Activity className="h-4 w-4" />
            Network
          </div>
          <div className="mt-3 flex items-center gap-2 text-xl font-bold">
            <span className={`flex h-2.5 w-2.5 rounded-full ${chain ? 'bg-green-500' : 'bg-gray-400'}`}></span>
            {networkName}
          </div>
        </div>

        <div className="rounded-xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Database className="h-4 w-4" />
            Latest Block
          </div>
          <div className="mt-3 text-3xl font-bold font-mono">
            {blockNumber ? blockNumber.toString() : "..."}
          </div>
        </div>

        <div className="rounded-xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Zap className="h-4 w-4" />
            Gas Price
          </div>
          <div className="mt-3 text-3xl font-bold font-mono">
            {gasPrice ? `${Number(formatGwei(gasPrice)).toFixed(1)}` : "..."}
            <span className="ml-1 text-sm font-normal text-muted-foreground">Gwei</span>
          </div>
        </div>
      </div>

      {/* Hero: Approval Risk Monitor */}
      <Link
        href="/dashboard/approvals"
        className="group flex flex-col justify-between rounded-xl border border-red-200 bg-gradient-to-br from-red-50 to-orange-50 p-6 shadow-sm transition hover:border-red-400 dark:border-red-900/50 dark:from-red-950/30 dark:to-orange-950/20 dark:hover:border-red-700"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-red-500" />
              <h3 className="text-lg font-semibold text-red-700 group-hover:text-red-600 dark:text-red-400">
                Approval Risk Monitor
              </h3>
            </div>
            <p className="mt-2 text-sm text-red-900/70 dark:text-red-200/70">
              Scan your watched wallets for risky ERC20 allowances. Detect unlimited approvals, flag high-risk spenders, and revoke with one click — all on-chain via{" "}
              <code className="rounded bg-red-100 px-1 font-mono text-xs dark:bg-red-900/40">
                approve(spender, 0)
              </code>
              .
            </p>
            <p className="mt-3 text-xs text-red-700/60 dark:text-red-300/50">
              Live{" "}
              <code className="font-mono">allowance(owner, spender)</code>{" "}
              reads · risk scoring · write-contract revoke · tx receipt tracking
            </p>
          </div>
        </div>
        <div className="mt-5 text-sm font-semibold text-red-600 dark:text-red-400">
          Scan approvals →
        </div>
      </Link>

      {/* Secondary Actions */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/dashboard/wallets"
          className="group flex flex-col justify-between rounded-xl border border-black/10 bg-white p-6 shadow-sm transition hover:border-[#1d4ed8] dark:border-white/10 dark:bg-[#0f151d] dark:hover:border-[#3b82f6]"
        >
          <div>
            <h3 className="text-lg font-semibold group-hover:text-[#1d4ed8] dark:group-hover:text-[#3b82f6]">Manage Watchlist</h3>
            <p className="mt-2 text-sm text-muted-foreground">Add EVM addresses to track. Approval scans run against these wallets automatically.</p>
          </div>
          <div className="mt-4 text-sm font-medium text-[#1d4ed8] dark:text-[#3b82f6]">Go to Wallets →</div>
        </Link>

        <Link
          href="/dashboard/tokens"
          className="group flex flex-col justify-between rounded-xl border border-black/10 bg-white p-6 shadow-sm transition hover:border-[#1d4ed8] dark:border-white/10 dark:bg-[#0f151d] dark:hover:border-[#3b82f6]"
        >
          <div>
            <h3 className="text-lg font-semibold group-hover:text-[#1d4ed8] dark:group-hover:text-[#3b82f6]">Token Portfolio</h3>
            <p className="mt-2 text-sm text-muted-foreground">View aggregated ERC20 balances across all your tracked wallets.</p>
          </div>
          <div className="mt-4 text-sm font-medium text-[#1d4ed8] dark:text-[#3b82f6]">Go to Tokens →</div>
        </Link>
      </div>

      {/* Quick Transfer */}
      <QuickTransfer />
    </div>
  );
}
