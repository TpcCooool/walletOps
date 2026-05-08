"use client";

import { useEffect, useState } from "react";
import { useWalletStore } from "@/lib/store/use-wallet-store";
import { internalApi } from "@/lib/api/client";
import { useIsClient } from "@/hooks/use-is-client";
import { shortAddress, formatDateTime } from "@/lib/format";
import { ExternalLink, ArrowRight, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { formatEther } from "viem";

type EtherscanTransaction = {
  blockNumber: string;
  timeStamp: string;
  hash: string;
  from: string;
  to: string;
  value: string;
  isError: string;
  txreceipt_status: string;
  functionName: string;
};

type WalletTxData = {
  address: string;
  transactions: EtherscanTransaction[];
};

type AggregatedTx = EtherscanTransaction & {
  walletAddress: string;
  walletLabel: string;
  isOutbound: boolean;
};

export function AggregatedTransactions() {
  const isClient = useIsClient();
  const { wallets } = useWalletStore();
  const [data, setData] = useState<WalletTxData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isClient || wallets.length === 0) return;

    const fetchTxs = async () => {
      setIsLoading(true);
      setError("");
      try {
        const promises = wallets.map((w) =>
          internalApi.get(`/wallets/${w.address}/transactions`).then(res => res as unknown as WalletTxData)
        );
        const results = await Promise.all(promises);
        setData(results);
      } catch (err: unknown) {
        console.error(err);
        setError("Failed to fetch some transactions.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchTxs();
  }, [isClient, wallets]);

  if (!isClient) return null;

  if (wallets.length === 0) {
    return (
      <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-sm text-muted-foreground shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
        Add wallets to your watchlist to see their recent transactions.
      </div>
    );
  }

  if (isLoading && data.length === 0) {
    return (
      <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-sm text-muted-foreground shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
        <span className="animate-pulse">Loading transaction history...</span>
      </div>
    );
  }

  // Aggregate and sort transactions by timestamp (newest first)
  const allTxs: AggregatedTx[] = data.flatMap((walletData) => {
    const walletInfo = wallets.find(w => w.address.toLowerCase() === walletData.address.toLowerCase());
    return walletData.transactions.map(tx => ({
      ...tx,
      walletAddress: walletData.address,
      walletLabel: walletInfo?.label || "Unknown",
      isOutbound: tx.from.toLowerCase() === walletData.address.toLowerCase(),
    }));
  }).sort((a, b) => Number(b.timeStamp) - Number(a.timeStamp));

  return (
    <div className="space-y-6">
      {error && <p className="text-sm text-red-500">{error}</p>}
      
      <div className="rounded-xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
        <div className="overflow-x-auto">
          {allTxs.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No recent transactions found for your watched wallets.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-black/10 bg-black/5 text-foreground/70 dark:border-white/10 dark:bg-white/5">
                <tr>
                  <th className="px-6 py-3 font-medium">Wallet</th>
                  <th className="px-6 py-3 font-medium">Type</th>
                  <th className="px-6 py-3 font-medium">Hash</th>
                  <th className="px-6 py-3 font-medium">Time</th>
                  <th className="px-6 py-3 font-medium">Value</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10 dark:divide-white/10">
                {allTxs.map((tx) => (
                  <tr key={`${tx.walletAddress}-${tx.hash}`} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="font-medium">{tx.walletLabel}</span>
                        <span className="text-xs text-muted-foreground font-mono">{shortAddress(tx.walletAddress)}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {tx.isOutbound ? (
                        <span className="flex w-fit items-center gap-1 rounded bg-red-100 px-2 py-1 text-xs font-medium text-red-800 dark:bg-red-900/30 dark:text-red-300">
                          <ArrowUpRight className="h-3 w-3" /> Send
                        </span>
                      ) : (
                        <span className="flex w-fit items-center gap-1 rounded bg-green-100 px-2 py-1 text-xs font-medium text-green-800 dark:bg-green-900/30 dark:text-green-300">
                          <ArrowDownLeft className="h-3 w-3" /> Receive
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <a
                        href={`https://etherscan.io/tx/${tx.hash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 font-mono text-[#1d4ed8] hover:underline dark:text-[#3b82f6]"
                      >
                        {shortAddress(tx.hash)}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                    <td className="px-6 py-4 text-foreground/70">
                      {formatDateTime(Number(tx.timeStamp) * 1000)}
                    </td>
                    <td className="px-6 py-4 font-mono font-medium">
                      {Number(formatEther(BigInt(tx.value))).toFixed(4)} ETH
                    </td>
                    <td className="px-6 py-4">
                      {tx.isError === "1" ? (
                        <span className="text-red-500 font-medium text-xs">Failed</span>
                      ) : (
                        <span className="text-green-500 font-medium text-xs">Success</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
