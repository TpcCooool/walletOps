"use client";

import { useEffect, useState } from "react";
import { useWalletStore } from "@/lib/store/use-wallet-store";
import { PageHeader } from "@/components/ui/page-header";
import { internalApi } from "@/lib/api/client";
import { useIsClient } from "@/hooks/use-is-client";
import { shortAddress } from "@/lib/format";

type TokenBalance = {
  symbol: string;
  contractAddress: string;
  decimals: number;
  rawBalance: string;
  formattedBalance: string;
};

type WalletTokens = {
  address: string;
  tokens: TokenBalance[];
};

export default function TokensPage() {
  const isClient = useIsClient();
  const { wallets } = useWalletStore();
  const [data, setData] = useState<WalletTokens[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isClient || wallets.length === 0) return;

    const fetchTokens = async () => {
      setIsLoading(true);
      setError("");
      try {
        const promises = wallets.map((w) =>
          internalApi.get(`/wallets/${w.address}/tokens`).then(res => res as unknown as { address: string; tokens: TokenBalance[] })
        );
        const results = await Promise.all(promises);
        setData(results);
      } catch (err: unknown) {
        console.error(err);
        setError("Failed to fetch some token balances.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchTokens();
  }, [isClient, wallets]);

  // Aggregate tokens across all wallets
  const aggregatedTokens = data.reduce((acc, walletData) => {
    walletData.tokens.forEach((token) => {
      if (!acc[token.symbol]) {
        acc[token.symbol] = {
          symbol: token.symbol,
          totalBalance: 0,
          walletsHolding: 0,
        };
      }
      acc[token.symbol].totalBalance += Number(token.formattedBalance);
      acc[token.symbol].walletsHolding += 1;
    });
    return acc;
  }, {} as Record<string, { symbol: string; totalBalance: number; walletsHolding: number }>);

  const aggregatedList = Object.values(aggregatedTokens).sort((a, b) => b.totalBalance - a.totalBalance);

  if (!isClient) return null;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Portfolio"
        title="Tokens"
        description="Aggregated view of ERC20 token balances across all wallets in your watchlist."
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
          <div className="lg:col-span-1 space-y-6">
            <h2 className="text-lg font-semibold">Total Assets</h2>
            <div className="rounded-xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
              {aggregatedList.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">No supported ERC20 tokens found.</div>
              ) : (
                <ul className="divide-y divide-black/10 dark:divide-white/10">
                  {aggregatedList.map((token) => (
                    <li key={token.symbol} className="flex items-center justify-between p-4">
                      <div>
                        <p className="font-medium">{token.symbol}</p>
                        <p className="text-xs text-muted-foreground">Across {token.walletsHolding} wallet(s)</p>
                      </div>
                      <p className="font-mono font-medium">{token.totalBalance.toFixed(2)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Breakdown per wallet */}
          <div className="lg:col-span-2 space-y-6">
            <h2 className="text-lg font-semibold">Wallet Breakdown</h2>
            {error && <p className="text-sm text-red-500">{error}</p>}
            
            <div className="grid gap-4 sm:grid-cols-2">
              {data.map((walletData) => {
                const walletInfo = wallets.find(w => w.address.toLowerCase() === walletData.address.toLowerCase());
                
                return (
                  <div key={walletData.address} className="rounded-xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
                    <div className="mb-4 flex items-center justify-between">
                      <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                        {walletInfo?.label || "Unknown"}
                      </span>
                      <span className="text-sm font-mono text-muted-foreground">
                        {shortAddress(walletData.address)}
                      </span>
                    </div>
                    
                    {walletData.tokens.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No tokens found.</p>
                    ) : (
                      <ul className="space-y-3">
                        {walletData.tokens.map(token => (
                          <li key={token.contractAddress} className="flex items-center justify-between text-sm">
                            <span className="font-medium text-foreground/80">{token.symbol}</span>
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
