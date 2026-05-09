"use client";

import { useWalletStore } from "@/lib/store/use-wallet-store";
import { useIsClient } from "@/hooks/use-is-client";
import { useBlockNumber, useGasPrice, useAccount } from "wagmi";
import { formatGwei } from "viem";
import { Wallet, Activity, Database, Zap } from "lucide-react";
import Link from "next/link";
import { QuickTransfer } from "@/components/wallet/quick-transfer";

export function WalletOverview() {
  const isClient = useIsClient();
  const { wallets } = useWalletStore();
  
  // Get chain status
  const { chain } = useAccount();
  const { data: blockNumber } = useBlockNumber({ watch: true, query: { enabled: isClient } });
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

      {/* Quick Actions */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Link 
          href="/dashboard/wallets"
          className="group flex flex-col justify-between rounded-xl border border-black/10 bg-white p-6 shadow-sm transition hover:border-[#1d4ed8] dark:border-white/10 dark:bg-[#0f151d] dark:hover:border-[#3b82f6]"
        >
          <div>
            <h3 className="text-lg font-semibold group-hover:text-[#1d4ed8] dark:group-hover:text-[#3b82f6]">Manage Watchlist</h3>
            <p className="mt-2 text-sm text-muted-foreground">Add or remove EVM addresses to track their balances and activities.</p>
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

      {/* Quick Actions (Write) */}
      <div className="grid gap-4 sm:grid-cols-2">
        <QuickTransfer />
      </div>
    </div>
  );
}
