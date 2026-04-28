"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { DataCard } from "@/components/ui/data-card";
import { getWalletSnapshot } from "@/features/sepolia/api";
import type { WalletSnapshot } from "@/features/sepolia/types";
import { useIsClient } from "@/hooks/use-is-client";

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
  const [wallet, setWallet] = useState<WalletSnapshot>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let cancelled = false;

    async function loadWallet() {
      if (!address) {
        setWallet(undefined);
        return;
      }

      try {
        const snapshot = await getWalletSnapshot(address);

        if (!cancelled) {
          setWallet(snapshot);
          setError(undefined);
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
          helper="Sepolia RPC transaction count"
        />
        <DataCard
          label="Balance"
          value={
            wallet
              ? `${Number(wallet.balanceEth).toFixed(6)} ETH`
              : "No wallet data"
          }
          helper="Native Sepolia ETH"
        />
      </div>

      <p className="text-sm leading-6 text-foreground/60">
        Sepolia RPC can read nonce, balance, blocks, logs, and individual
        transactions by hash. Full recent transaction history by address needs an
        indexer such as Etherscan, Alchemy, or The Graph, so this page links to
        the source of truth instead of showing fabricated rows.
      </p>

      {wallet ? (
        <a
          href={`${wallet.explorerUrl}#internaltx`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex rounded-md border border-black/10 px-4 py-2 text-sm font-medium transition hover:bg-black/[0.04] dark:border-white/10 dark:hover:bg-white/[0.06]"
        >
          Open Sepolia transaction history
        </a>
      ) : null}
    </section>
  );
}
