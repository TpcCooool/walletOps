"use client";

import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useChainId } from "wagmi";
import { useWalletStore } from "@/lib/store/use-wallet-store";
import { internalApi } from "@/lib/api/client";
import { useIsClient } from "@/hooks/use-is-client";
import { shortAddress, formatDateTime } from "@/lib/format";
import { ExternalLink, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { formatEther } from "viem";
import {
  getExplorerTxUrl,
  getNativeCurrencySymbolByChainId,
  getSupportedChainById,
} from "@/lib/chains";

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
  methodId?: string;
  input?: string;
  asset?: string;
  valueFormatted?: string;
  category?: string;
  contractAddress?: string | null;
};

type WalletTxData = {
  chainId?: number;
  address: string;
  transactions: EtherscanTransaction[];
};

type WalletTxLoadFailure = {
  address: string;
  label: string;
  message: string;
};

type AggregatedTx = EtherscanTransaction & {
  chainId: number;
  walletAddress: string;
  walletLabel: string;
  isOutbound: boolean;
};

function getErrorMessage(error: unknown) {
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;

    if (typeof message === "string" && message) {
      return message;
    }
  }

  return "Failed to fetch transactions";
}

function getTxMethod(tx: EtherscanTransaction) {
  if (tx.category) {
    return tx.category;
  }

  if (tx.functionName) {
    return tx.functionName.split("(")[0] || tx.functionName;
  }

  if (tx.methodId && tx.methodId !== "0x") {
    return tx.methodId;
  }

  if (tx.input && tx.input !== "0x") {
    return "Contract Call";
  }

  return "Transfer";
}

function getCounterparty(tx: AggregatedTx) {
  return tx.isOutbound ? tx.to : tx.from;
}

function getTxAmount(tx: AggregatedTx) {
  if (tx.valueFormatted) {
    return tx.valueFormatted;
  }

  return Number(formatEther(BigInt(tx.value))).toFixed(4);
}

export function AggregatedTransactions() {
  const isClient = useIsClient();
  const chainId = useChainId();
  const walletKeys = useWalletStore(
    useShallow((state) =>
      state.wallets.map((wallet) => `${wallet.address}\u0000${wallet.label}`),
    ),
  );
  const wallets = useMemo(
    () =>
      walletKeys.map((key) => {
        const separatorIndex = key.indexOf("\u0000");

        return {
          address: key.slice(0, separatorIndex),
          label: key.slice(separatorIndex + 1),
        };
      }),
    [walletKeys],
  );
  const [data, setData] = useState<WalletTxData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [failedWallets, setFailedWallets] = useState<WalletTxLoadFailure[]>([]);

  useEffect(() => {
    if (!isClient) return;

    if (wallets.length === 0) return;

    let isCancelled = false;
    const abortController = new AbortController();

    const fetchTxs = async () => {
      setIsLoading(true);
      setError("");
      setFailedWallets([]);

      const results: WalletTxData[] = [];
      const failures: WalletTxLoadFailure[] = [];

      for (const wallet of wallets) {
        if (abortController.signal.aborted) {
          break;
        }

        try {
          const walletData = await internalApi.get(
            `/wallets/${wallet.address}/transactions?chainId=${chainId}`,
            { signal: abortController.signal },
          );
          results.push(walletData as unknown as WalletTxData);
        } catch (err: unknown) {
          if (abortController.signal.aborted) {
            break;
          }

          failures.push({
            address: wallet.address,
            label: wallet.label,
            message: getErrorMessage(err),
          });
        }
      }

      if (isCancelled) {
        return;
      }

      setData(results);
      setFailedWallets(failures);

      if (failures.length > 0) {
        setError(
          `Failed to fetch transactions for ${failures.length} wallet${
            failures.length === 1 ? "" : "s"
          }.`,
        );
      }

      if (!isCancelled) {
        setIsLoading(false);
      }
    };

    fetchTxs();

    return () => {
      isCancelled = true;
      abortController.abort();
    };
  }, [chainId, isClient, wallets]);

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
      chainId: walletData.chainId ?? 1,
      walletAddress: walletData.address,
      walletLabel: walletInfo?.label || "Unknown",
      isOutbound: tx.from.toLowerCase() === walletData.address.toLowerCase(),
    }));
  }).sort((a, b) => Number(b.timeStamp) - Number(a.timeStamp));

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <p>{error}</p>
          {failedWallets.length > 0 && (
            <p className="mt-1 text-xs">
              {failedWallets
                .map((wallet) => `${wallet.label} (${shortAddress(wallet.address)})`)
                .join(", ")}
            </p>
          )}
        </div>
      )}
      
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
                  <th className="px-6 py-3 font-medium">Action</th>
                  <th className="px-6 py-3 font-medium">Asset</th>
                  <th className="px-6 py-3 font-medium">Amount</th>
                  <th className="px-6 py-3 font-medium">Counterparty</th>
                  <th className="px-6 py-3 font-medium">Method</th>
                  <th className="px-6 py-3 font-medium">Chain</th>
                  <th className="px-6 py-3 font-medium">Time</th>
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
                    <td className="px-6 py-4 font-medium">
                      {tx.asset ?? getNativeCurrencySymbolByChainId(tx.chainId)}
                    </td>
                    <td className="px-6 py-4 font-mono font-medium">
                      {getTxAmount(tx)}
                    </td>
                    <td className="px-6 py-4">
                      {(() => {
                        const counterparty = getCounterparty(tx);
                        const txExplorerUrl = getExplorerTxUrl(tx.chainId, tx.hash);
                        return txExplorerUrl ? (
                      <a
                        href={txExplorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 font-mono text-[#1d4ed8] hover:underline dark:text-[#3b82f6]"
                      >
                        {counterparty ? shortAddress(counterparty) : "Contract Creation"}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                        ) : (
                          <span className="font-mono">
                            {counterparty ? shortAddress(counterparty) : "Contract Creation"}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-6 py-4">
                      <span className="rounded bg-black/5 px-2 py-1 text-xs font-medium dark:bg-white/10">
                        {getTxMethod(tx)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-foreground/70">
                      {getSupportedChainById(tx.chainId)?.name ?? `Chain ${tx.chainId}`}
                    </td>
                    <td className="px-6 py-4 text-foreground/70">
                      <div className="flex flex-col gap-1">
                        <span>{formatDateTime(Number(tx.timeStamp) * 1000)}</span>
                        {(() => {
                          const txExplorerUrl = getExplorerTxUrl(tx.chainId, tx.hash);
                          return txExplorerUrl ? (
                            <a
                              href={txExplorerUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1 font-mono text-xs text-[#1d4ed8] hover:underline dark:text-[#3b82f6]"
                            >
                              {shortAddress(tx.hash)}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="font-mono text-xs">
                              {shortAddress(tx.hash)}
                            </span>
                          );
                        })()}
                      </div>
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
