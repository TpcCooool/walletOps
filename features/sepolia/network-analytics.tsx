"use client";

import { useEffect, useState } from "react";
import { useChainId } from "wagmi";
import { DataCard } from "@/components/ui/data-card";
import { getNetworkSnapshot } from "@/features/sepolia/api";
import type { NetworkSnapshot } from "@/features/sepolia/types";

export function NetworkAnalytics() {
  const chainId = useChainId();
  const [network, setNetwork] = useState<NetworkSnapshot>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let cancelled = false;

    async function loadNetwork() {
      try {
        const snapshot = await getNetworkSnapshot(chainId);

        if (!cancelled) {
          setNetwork(snapshot);
          setError(undefined);
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load network",
          );
        }
      }
    }

    void loadNetwork();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="space-y-5 rounded-lg border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
      {error ? (
        <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-200">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <DataCard
          label="Chain ID"
          value={network ? network.chainId.toString() : "Loading"}
        />
        <DataCard
          label="Latest block"
          value={network?.blockNumber ?? "Loading"}
        />
        <DataCard
          label="Gas price"
          value={
            network
              ? `${Number(network.gasPriceGwei).toFixed(3)} gwei`
              : "Loading"
          }
        />
        <DataCard label="RPC host" value={network?.rpcHost ?? "Loading"} />
      </div>
    </section>
  );
}
