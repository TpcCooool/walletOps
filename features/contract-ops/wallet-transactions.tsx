"use client";

import { useEffect, useState } from "react";
import { useAccount, useChainId } from "wagmi";
import { DataCard } from "@/components/ui/data-card";
import {
  getWalletSnapshot,
  getWalletTransactions,
} from "@/features/contract-ops/api";
import type {
  WalletSnapshot,
  WalletTransaction,
  WalletTransactionsSnapshot,
} from "@/features/contract-ops/types";
import { useIsClient } from "@/hooks/use-is-client";
import { shortAddress } from "@/lib/format";

function formatAge(timestamp: string) {
  const seconds = Number(timestamp);

  if (!Number.isFinite(seconds)) {
    return "Unknown";
  }

  const diffSeconds = Math.max(Math.floor(Date.now() / 1000) - seconds, 0);
  const units = [
    { label: "day", seconds: 86_400 },
    { label: "hr", seconds: 3_600 },
    { label: "min", seconds: 60 },
  ];

  for (const unit of units) {
    if (diffSeconds >= unit.seconds) {
      const value = Math.floor(diffSeconds / unit.seconds);

      return `${value} ${unit.label}${value === 1 ? "" : "s"} ago`;
    }
  }

  return "Just now";
}

function formatEth(value: string, maximumFractionDigits = 6) {
  return `${Number(value).toLocaleString("en-US", {
    maximumFractionDigits,
  })} ETH`;
}

function TransactionTable({
  address,
  transactions,
}: {
  address: string;
  transactions: WalletTransaction[];
}) {
  const normalizedAddress = address.toLowerCase();

  if (transactions.length === 0) {
    return (
      <p className="rounded-md border border-black/10 px-4 py-6 text-sm text-foreground/60 dark:border-white/10">
        No recent transactions found for this wallet.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-md border border-black/10 dark:border-white/10">
      <table className="min-w-[920px] w-full text-left text-sm">
        <thead className="border-b border-black/10 bg-black/[0.02] text-foreground/70 dark:border-white/10 dark:bg-white/[0.04]">
          <tr>
            <th className="px-4 py-3 font-medium">Transaction Hash</th>
            <th className="px-4 py-3 font-medium">Method</th>
            <th className="px-4 py-3 font-medium">Block</th>
            <th className="px-4 py-3 font-medium">Age</th>
            <th className="px-4 py-3 font-medium">From</th>
            <th className="px-4 py-3 font-medium">To</th>
            <th className="px-4 py-3 font-medium">Amount</th>
            <th className="px-4 py-3 font-medium">Txn Fee</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-black/10 dark:divide-white/10">
          {transactions.map((transaction) => {
            const isIncoming =
              transaction.to.toLowerCase() === normalizedAddress;
            const toLabel = transaction.to
              ? shortAddress(transaction.to)
              : transaction.createdContractAddress
                ? shortAddress(transaction.createdContractAddress)
                : "Contract creation";
            const createdContractExplorerUrl = !transaction.to
              ? transaction.createdContractExplorerUrl
              : null;

            return (
              <tr key={transaction.hash}>
                <td className="px-4 py-3">
                  <a
                    href={transaction.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono font-medium text-[#1d4ed8]"
                  >
                    {shortAddress(transaction.hash)}
                  </a>
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex rounded-md border border-black/10 px-3 py-1 text-xs dark:border-white/10">
                    {transaction.method}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-[#1d4ed8]">
                  {transaction.blockNumber}
                </td>
                <td className="px-4 py-3">{formatAge(transaction.timestamp)}</td>
                <td className="px-4 py-3 font-mono">
                  {shortAddress(transaction.from)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-200">
                      {isIncoming ? "IN" : "OUT"}
                    </span>
                    {createdContractExplorerUrl ? (
                      <a
                        href={createdContractExplorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-[#1d4ed8]"
                      >
                        New Contract {toLabel}
                      </a>
                    ) : (
                      <span className="font-mono">{toLabel}</span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">{formatEth(transaction.valueEth)}</td>
                <td className="px-4 py-3 text-foreground/65">
                  {formatEth(transaction.transactionFeeEth, 8)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function WalletTransactions() {
  const isClient = useIsClient();

  if (!isClient) {
    return (
      <section className="grid gap-4 md:grid-cols-3">
        {["Wallet", "Nonce", "Balance"].map((label) => (
          <DataCard key={label} label={label} value="Loading" />
        ))}
      </section>
    );
  }

  return <WalletTransactionsInner />;
}

function WalletTransactionsInner() {
  const { address } = useAccount();
  const chainId = useChainId();
  const [wallet, setWallet] = useState<WalletSnapshot>();
  const [history, setHistory] = useState<WalletTransactionsSnapshot>();
  const [error, setError] = useState<string>();
  const [historyError, setHistoryError] = useState<string>();
  const hasCurrentHistory =
    Boolean(address) && history?.address.toLowerCase() === address?.toLowerCase();
  const isLoadingHistory =
    Boolean(address) && !hasCurrentHistory && !historyError;

  useEffect(() => {
    let cancelled = false;

    async function loadWallet() {
      if (!address) {
        setWallet(undefined);
        setHistory(undefined);
        setHistoryError(undefined);
        return;
      }

      try {
        const [snapshot, transactions] = await Promise.allSettled([
          getWalletSnapshot(address, chainId),
          getWalletTransactions(address, chainId),
        ]);

        if (!cancelled) {
          if (snapshot.status === "fulfilled") {
            setWallet(snapshot.value);
            setError(undefined);
          } else {
            setError(
              snapshot.reason instanceof Error
                ? snapshot.reason.message
                : "Unable to load wallet",
            );
          }

          if (transactions.status === "fulfilled") {
            setHistory(transactions.value);
            setHistoryError(undefined);
          } else {
            setHistory(undefined);
            setHistoryError(
              transactions.reason instanceof Error
                ? transactions.reason.message
                : "Unable to load wallet transactions",
            );
          }
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load wallet",
          );
        }
      }
    }

    void loadWallet();

    return () => {
      cancelled = true;
    };
  }, [address]);

  return (
    <section className="space-y-5 rounded-lg border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
      {error ? (
        <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-200">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <DataCard
          label="Wallet"
          value={address ?? "Connect wallet first"}
          helper="Connected wallet address"
        />
        <DataCard
          label="Nonce"
          value={wallet ? wallet.transactionCount.toString() : "No wallet data"}
          helper="RPC transaction count"
        />
        <DataCard
          label="Balance"
          value={
            wallet
              ? `${Number(wallet.balanceEth).toFixed(6)} ETH`
              : "No wallet data"
          }
          helper="Native ETH"
        />
      </div>

      {historyError ? (
        <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-100">
          {historyError}
        </p>
      ) : null}

      {isLoadingHistory ? (
        <p className="rounded-md border border-black/10 px-4 py-6 text-sm text-foreground/60 dark:border-white/10">
          Loading recent transactions...
        </p>
      ) : history ? (
        <TransactionTable
          address={history.address}
          transactions={history.transactions}
        />
      ) : null}

      {wallet ? (
        <a
          href={wallet.explorerUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex rounded-md border border-black/10 px-4 py-2 text-sm font-medium transition hover:bg-black/[0.04] dark:border-white/10 dark:hover:bg-white/[0.06]"
        >
          Open transaction history
        </a>
      ) : null}
    </section>
  );
}
