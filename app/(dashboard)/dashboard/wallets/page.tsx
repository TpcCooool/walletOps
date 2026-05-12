"use client";

import { useEffect, useState } from "react";
import { isAddress } from "viem";
import { Copy, ExternalLink, Trash2, Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { useWalletStore } from "@/lib/store/use-wallet-store";
import { shortAddress } from "@/lib/format";
import { useIsClient } from "@/hooks/use-is-client";
import { WalletBalance } from "@/components/wallet/wallet-balance";
import { useChainId } from "wagmi";
import { getSupportedChainById } from "@/lib/chains";

const demoWallets = [
  {
    label: "Vitalik Buterin",
    address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  },
] as const;

export default function WalletsPage() {
  const { wallets, addWallet, removeWallet, loadWallets, hasLoaded, isLoading, loadError } =
    useWalletStore();
  const chainId = useChainId();
  const [newAddress, setNewAddress] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [error, setError] = useState("");
  const isClient = useIsClient();
  const explorerUrl = getSupportedChainById(chainId)?.explorerUrl;

  useEffect(() => {
    if (!isClient || hasLoaded) {
      return;
    }
    void loadWallets();
  }, [hasLoaded, isClient, loadWallets]);

  const handleAddWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!newAddress) {
      setError("Please enter a wallet address.");
      return;
    }

    if (!isAddress(newAddress)) {
      setError("Invalid EVM address format.");
      return;
    }

    if (wallets.some((w) => w.address.toLowerCase() === newAddress.toLowerCase())) {
      setError("Wallet is already in your watchlist.");
      return;
    }

    const created = await addWallet(newAddress, newLabel || "Watch Wallet");
    if (!created) {
      setError("Failed to add wallet. Please retry.");
      return;
    }

    setNewAddress("");
    setNewLabel("");
  };

  const handleAddDemoWallet = async ({
    address,
    label,
  }: {
    address: string;
    label: string;
  }) => {
    setError("");

    if (wallets.some((w) => w.address.toLowerCase() === address.toLowerCase())) {
      setError(`${label} is already in your watchlist.`);
      return;
    }

    const created = await addWallet(address, label);
    if (!created) {
      setError(`Failed to add ${label}. Please retry.`);
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      // Could add a toast here
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Watchlist"
        title="Wallets"
        description="Manage your multi-wallet watchlist. Add addresses to track their assets, tokens, and transactions across multiple chains."
      />

      <div className="rounded-xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
        <div className="p-6 border-b border-black/10 dark:border-white/10">
          <h2 className="text-lg font-medium">Add New Wallet</h2>
          <form onSubmit={handleAddWallet} className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="flex-1 space-y-2">
              <label htmlFor="address" className="text-sm font-medium">Address</label>
              <input
                id="address"
                type="text"
                placeholder="0x..."
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                className="w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm outline-none focus:border-[#1d4ed8] focus:ring-1 focus:ring-[#1d4ed8] dark:border-white/10"
              />
            </div>
            <div className="flex-1 space-y-2">
              <label htmlFor="label" className="text-sm font-medium">Label (Optional)</label>
              <input
                id="label"
                type="text"
                placeholder="e.g. Main Wallet, Airdrop"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                className="w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm outline-none focus:border-[#1d4ed8] focus:ring-1 focus:ring-[#1d4ed8] dark:border-white/10"
              />
            </div>
            <div className="sm:pt-7">
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#1d4ed8] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1e40af] disabled:opacity-50 sm:w-auto"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>
          </form>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">Demo wallets</span>
            {demoWallets.map((wallet) => (
              <button
                key={wallet.address}
                type="button"
                onClick={() => void handleAddDemoWallet(wallet)}
                className="rounded-md border border-black/10 px-3 py-1.5 text-sm font-medium transition hover:bg-black/[0.04] dark:border-white/10 dark:hover:bg-white/[0.06]"
              >
                Add {wallet.label}
              </button>
            ))}
          </div>
          {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
        </div>

        <div className="overflow-x-auto">
          {!isClient || (isLoading && !hasLoaded) ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Loading watchlist from cloud...
            </div>
          ) : loadError ? (
            <div className="p-8 text-center text-sm text-red-500">{loadError}</div>
          ) : wallets.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No wallets in your watchlist yet. Add one above to get started.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-black/10 bg-black/5 text-foreground/70 dark:border-white/10 dark:bg-white/5">
                <tr>
                  <th className="px-6 py-3 font-medium">Label</th>
                  <th className="px-6 py-3 font-medium">Address</th>
                  <th className="px-6 py-3 font-medium">Added At</th>
                  <th className="px-6 py-3 font-medium">Balance</th>
                  <th className="px-6 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10 dark:divide-white/10">
                {wallets.map((wallet) => (
                  <tr key={wallet.address} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                        {wallet.label}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-mono">{shortAddress(wallet.address)}</td>
                    <td className="px-6 py-4 text-foreground/70">
                      {new Date(wallet.addedAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 font-medium">
                      <WalletBalance address={wallet.address as `0x${string}`} />
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => copyToClipboard(wallet.address)}
                          className="rounded p-1.5 text-foreground/60 hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10"
                          title="Copy Address"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                        {explorerUrl ? (
                          <a
                            href={`${explorerUrl}/address/${wallet.address}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded p-1.5 text-foreground/60 hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10"
                            title="Open in block explorer"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="rounded p-1.5 text-foreground/40"
                            title="Explorer unavailable for current chain"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          onClick={() => void removeWallet(wallet.address)}
                          className="rounded p-1.5 text-red-500/70 hover:bg-red-500/10 hover:text-red-500"
                          title="Remove Wallet"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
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
