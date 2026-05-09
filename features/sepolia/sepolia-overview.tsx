"use client";

import { useEffect, useState } from "react";
import { useAccount, useChainId, useSwitchChain } from "wagmi";
import { DataCard } from "@/components/ui/data-card";
import { StatCard } from "@/components/ui/stat-card";
import { getNetworkSnapshot, getWalletSnapshot } from "@/features/sepolia/api";
import type {
  NetworkSnapshot,
  WalletSnapshot,
} from "@/features/sepolia/types";
import { shortAddress } from "@/lib/format";
import { useIsClient } from "@/hooks/use-is-client";

export function ChainOverview() {
  const isClient = useIsClient();

  if (!isClient) {
    return (
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {["Connected wallet", "Current chain", "Latest block", "Gas price"].map(
          (label) => (
            <StatCard key={label} label={label} value="Loading" helper=" " />
          ),
        )}
      </section>
    );
  }

  return <ChainOverviewInner />;
}

function ChainOverviewInner() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChain } = useSwitchChain();
  const [network, setNetwork] = useState<NetworkSnapshot>();
  const [wallet, setWallet] = useState<WalletSnapshot>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [networkSnapshot, walletSnapshot] = await Promise.all([
          getNetworkSnapshot(chainId),
          address
            ? getWalletSnapshot(address, chainId)
            : Promise.resolve(undefined),
        ]);

        if (!cancelled) {
          setNetwork(networkSnapshot);
          setWallet(walletSnapshot);
          setError(undefined);
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load chain data",
          );
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [address, chainId]);

  const chainName = network?.chainId ? `Chain ${network.chainId}` : `Chain ${chainId}`;

  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-200">
          {error}
        </div>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Connected wallet"
          value={address ? shortAddress(address) : "Not connected"}
          helper={isConnected ? "Wallet session active" : "Connect a wallet"}
        />
        <StatCard
          label="Current chain"
          value={chainName}
          helper={isConnected ? "Connected" : "Switch chain"}
        />
        <StatCard
          label="Latest block"
          value={network?.blockNumber ?? "Loading"}
          helper={network ? `RPC ${network.rpcHost}` : "Reading RPC"}
        />
        <StatCard
          label="Gas price"
          value={
            network
              ? `${Number(network.gasPriceGwei).toFixed(3)} gwei`
              : "Loading"
          }
          helper="Live gas price"
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <DataCard
          label="Wallet address"
          value={wallet?.address ?? address ?? "Connect wallet first"}
          helper={wallet?.explorerUrl ? "Verified against RPC" : undefined}
        />
        <DataCard
          label="ETH balance"
          value={
            wallet
              ? `${Number(wallet.balanceEth).toFixed(6)} ETH`
              : "No wallet data"
          }
          helper="Native token balance"
        />
        <DataCard
          label="Wallet nonce"
          value={wallet ? wallet.transactionCount.toString() : "No wallet data"}
          helper="RPC transaction count"
        />
      </section>

      {wallet ? (
        <a
          href={wallet.explorerUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex rounded-md border border-black/10 px-4 py-2 text-sm font-medium transition hover:bg-black/[0.04] dark:border-white/10 dark:hover:bg-white/[0.06]"
        >
          Open wallet on block explorer
        </a>
      ) : null}
    </div>
  );
}

// Backward compat alias
export const SepoliaOverview = ChainOverview;
