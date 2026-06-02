"use client";

import { useState } from "react";
import {
  useChainId,
  useSendTransaction,
  useWaitForTransactionReceipt,
} from "wagmi";
import { parseEther, isAddress } from "viem";
import { Send, CheckCircle2, AlertCircle } from "lucide-react";
import {
  getExplorerTxUrl,
  getNativeCurrencySymbolByChainId,
  getSupportedChainById,
} from "@/lib/chains";

export function QuickTransfer() {
  const chainId = useChainId();
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const { data: hash, sendTransaction, isPending, error: sendError } = useSendTransaction();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });
  const txExplorerUrl = hash ? getExplorerTxUrl(chainId, hash) : null;
  const chainName = getSupportedChainById(chainId)?.name ?? `Chain ${chainId}`;
  const nativeSymbol = getNativeCurrencySymbolByChainId(chainId);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAddress(to) || !amount) return;
    sendTransaction({ to, value: parseEther(amount) });
  };

  return (
    <div className="rounded-xl border border-black/10 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
      <h3 className="flex items-center gap-2 text-lg font-semibold">
        <Send className="h-5 w-5 text-[#1d4ed8] dark:text-[#3b82f6]" />
        Quick Transfer ({nativeSymbol})
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Send native token directly from your connected wallet on {chainName}.
      </p>

      <form onSubmit={handleSend} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
          <div>
            <label className="text-sm font-medium">Recipient Address</label>
            <input
              value={to}
              onChange={(e) => setTo(e.target.value.trim())}
              placeholder="0x..."
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 font-mono text-sm outline-none transition focus:border-[#1d4ed8] dark:border-white/10"
              required
            />
          </div>
          <div>
            <label className="text-sm font-medium">Amount ({nativeSymbol})</label>
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.01"
              type="number"
              step="any"
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm outline-none transition focus:border-[#1d4ed8] dark:border-white/10"
              required
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending || isConfirming || !isAddress(to) || !amount}
          className="w-full rounded-md bg-[#1d4ed8] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1e40af] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {isPending ? "Confirming in Wallet..." : isConfirming ? "Waiting for network..." : "Send Transaction"}
        </button>
      </form>

      {sendError && (
        <div className="mt-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <p className="break-all">{sendError.message.split('\n')[0]}</p>
        </div>
      )}

      {isSuccess && hash && (
        <div className="mt-4 flex items-start gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-700 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-400">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p>Transaction Successful!</p>
            {txExplorerUrl ? (
              <a
                href={txExplorerUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 font-mono text-xs underline"
              >
                {hash}
              </a>
            ) : (
              <p className="mt-1 break-all font-mono text-xs">{hash}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
