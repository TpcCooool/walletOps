"use client";

import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useWalletStore } from "@/lib/store/use-wallet-store";
import { PageHeader } from "@/components/ui/page-header";
import { internalApi } from "@/lib/api/client";
import { useIsClient } from "@/hooks/use-is-client";
import { shortAddress } from "@/lib/format";
import { useChainId } from "wagmi";
import { getSupportedChainById } from "@/lib/chains";

type TokenBalance = {
  name: string;
  symbol: string;
  contractAddress: string;
  decimals: number;
  rawBalance: string;
  formattedBalance: string;
  logo: string | null;
};

type WalletTokens = {
  chainId: number;
  network: string;
  source: string;
  address: string;
  tokens: TokenBalance[];
};

export default function TokensPage() {
  const isClient = useIsClient();
  const chainId = useChainId();
  const chainName = getSupportedChainById(chainId)?.name ?? `Chain ${chainId}`;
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
  const [data, setData] = useState<WalletTokens[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isClient) return;

    if (wallets.length === 0) return;

    let isCancelled = false;
    const abortController = new AbortController();

    const fetchTokens = async () => {
      setIsLoading(true);
      setError("");
      try {
        const promises = wallets.map((w) =>
          internalApi
            .get(`/wallets/${w.address}/tokens?chainId=${chainId}`, {
              signal: abortController.signal,
            })
            .then((res) => res as unknown as WalletTokens)
        );
        const results = await Promise.all(promises);
        if (isCancelled) return;
        setData(results);
      } catch (err: unknown) {
        if (abortController.signal.aborted) return;
        console.error(err);
        const message =
          err && typeof err === "object" && "message" in err
            ? String((err as { message: string }).message)
            : "Failed to fetch some token balances.";
        setError(message);
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchTokens();

    return () => {
      isCancelled = true;
      abortController.abort();
    };
  }, [chainId, isClient, wallets]);

  // Aggregate tokens across all wallets
  const aggregatedTokens = data.reduce((acc, walletData) => {
    walletData.tokens.forEach((token) => {
      const key = `${walletData.chainId}:${token.contractAddress.toLowerCase()}`;

      if (!acc[key]) {
        acc[key] = {
          contractAddress: token.contractAddress,
          symbol: token.symbol,
          name: token.name,
          totalBalance: 0,
          walletsHolding: 0,
        };
      }
      acc[key].totalBalance += Number(token.formattedBalance);
      acc[key].walletsHolding += 1;
    });
    return acc;
  }, {} as Record<
    string,
    {
      contractAddress: string;
      symbol: string;
      name: string;
      totalBalance: number;
      walletsHolding: number;
    }
  >);

  const aggregatedList = Object.values(aggregatedTokens).sort((a, b) => b.totalBalance - a.totalBalance);

  if (!isClient) return null;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Portfolio"
        title="Tokens"
        description={`Current-chain ERC20 balances across all wallets in your watchlist. Data is read from Alchemy on ${chainName}.`}
      />

      {wallets.length === 0 ? (
        <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-sm text-muted-foreground shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
          Add wallets to your watchlist to see aggregated token balances.
        </div>
      ) : isLoading && data.length === 0 ? (
        <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-sm text-muted-foreground shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
          <span className="animate-pulse">Scanning wallets for tokens...</span>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Aggregated View */}
          <div className="space-y-6 lg:col-span-1">
            <div>
              <h2 className="text-lg font-semibold">Current-chain Assets</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Network: {chainName}
              </p>
            </div>
            <div className="rounded-xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
              {aggregatedList.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">
                  No ERC20 token balances found on this chain.
                </div>
              ) : (
                <ul className="divide-y divide-black/10 dark:divide-white/10">
                  {aggregatedList.map((token) => (
                    <li
                      key={token.contractAddress}
                      className="flex items-center justify-between gap-4 p-4"
                    >
                      <div>
                        <p className="font-medium">{token.symbol}</p>
                        <p className="text-xs text-muted-foreground">
                          {token.name} - {shortAddress(token.contractAddress)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Across {token.walletsHolding} wallet(s)
                        </p>
                      </div>
                      <p className="font-mono font-medium">{token.totalBalance.toFixed(2)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Breakdown per wallet */}
          <div className="space-y-6 lg:col-span-2">
            <h2 className="text-lg font-semibold">Wallet Breakdown</h2>
            {error && <p className="text-sm text-red-500">{error}</p>}
            
            <div className="grid gap-4 sm:grid-cols-2">
              {data.map((walletData) => {
                const walletInfo = wallets.find(w => w.address.toLowerCase() === walletData.address.toLowerCase());
                
                return (
                  <div
                    key={walletData.address}
                    className="rounded-xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0f151d]"
                  >
                    <div className="mb-4 flex items-center justify-between">
                      <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                        {walletInfo?.label || "Unknown"}
                      </span>
                      <span className="text-sm font-mono text-muted-foreground">
                        {shortAddress(walletData.address)}
                      </span>
                    </div>
                    <p className="mb-4 text-xs text-muted-foreground">
                      {walletData.network} - {walletData.source}
                    </p>
                    
                    {walletData.tokens.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No tokens found.</p>
                    ) : (
                      <ul className="space-y-3">
                        {walletData.tokens.map(token => (
                          <li
                            key={token.contractAddress}
                            className="flex items-center justify-between gap-4 text-sm"
                          >
                            <span className="min-w-0">
                              <span className="block font-medium text-foreground/80">
                                {token.symbol}
                              </span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {shortAddress(token.contractAddress)}
                              </span>
                            </span>
                            <span className="font-mono">{Number(token.formattedBalance).toFixed(4)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
