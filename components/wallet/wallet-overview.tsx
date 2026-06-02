"use client";

import { useWalletStore } from "@/lib/store/use-wallet-store";
import { useIsClient } from "@/hooks/use-is-client";
import { useBlockNumber, useGasPrice, useAccount } from "wagmi";
import { formatGwei } from "viem";
import { Wallet, Activity, Database, Zap, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { QuickTransfer } from "@/components/wallet/quick-transfer";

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
      <div className="grid gap-4 sm:grid-cols-2">
        <QuickTransfer />
      </div>
    </div>
  );
}
