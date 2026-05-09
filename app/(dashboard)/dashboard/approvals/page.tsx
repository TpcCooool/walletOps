"use client";

import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { useWalletStore } from "@/lib/store/use-wallet-store";
import { internalApi } from "@/lib/api/client";
import { useIsClient } from "@/hooks/use-is-client";
import { shortAddress, formatTokenAmount } from "@/lib/format";
import { ExternalLink, ShieldAlert } from "lucide-react";
import { erc20Abi } from "viem";
import { mainnet } from "wagmi/chains";
import { useWaitForTransactionReceipt, useWriteContract } from "wagmi";

type ApprovalRow = {
  tokenAddress: string;
  tokenSymbol: string;
  tokenDecimals: number;
  spender: string;
  allowanceRaw: string;
  allowanceFormatted: string;
  riskLevel: "unlimited" | "high" | "normal";
  riskReason: string;
  explorerUrl: string;
};

type WalletApprovals = {
  requestId?: string;
  address: string;
  source?: "indexer+allowance" | "rpc_logs+allowance";
  approvals: ApprovalRow[];
  summary: {
    total: number;
    unlimited: number;
    high: number;
    normal: number;
  };
};

const riskColors: Record<ApprovalRow["riskLevel"], string> = {
  unlimited: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  high: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300",
  normal: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
};

export default function ApprovalsPage() {
  const isClient = useIsClient();
  const { wallets } = useWalletStore();
  const [data, setData] = useState<WalletApprovals[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [revokeTarget, setRevokeTarget] = useState<{
    tokenAddress: string;
    spender: string;
  } | null>(null);
  const { writeContractAsync, data: revokeHash, isPending: isRevoking } =
    useWriteContract();
  const { isLoading: isWaitingRevoke } = useWaitForTransactionReceipt({
    hash: revokeHash,
  });

  useEffect(() => {
    if (!isClient || wallets.length === 0) return;

    const fetchApprovals = async () => {
      setIsLoading(true);
      setError("");
      try {
        const responses = await Promise.all(
          wallets.map((wallet) =>
            internalApi
              .get(`/wallets/${wallet.address}/approvals`)
              .then((payload) => payload as unknown as WalletApprovals),
          ),
        );
        setData(responses);
      } catch (err) {
        const message =
          err && typeof err === "object" && "message" in err
            ? String((err as { message: string }).message)
            : "Failed to scan approvals.";
        setError(message);
      } finally {
        setIsLoading(false);
      }
    };

    fetchApprovals();
  }, [isClient, wallets]);

  const summary = useMemo(() => {
    return data.reduce(
      (acc, wallet) => {
        acc.total += wallet.summary.total;
        acc.unlimited += wallet.summary.unlimited;
        acc.high += wallet.summary.high;
        acc.normal += wallet.summary.normal;
        return acc;
      },
      { total: 0, unlimited: 0, high: 0, normal: 0 },
    );
  }, [data]);

  async function handleRevoke(tokenAddress: string, spender: string) {
    try {
      setError("");
      setRevokeTarget({ tokenAddress, spender });
      await writeContractAsync({
        chainId: mainnet.id,
        address: tokenAddress as `0x${string}`,
        abi: erc20Abi,
        functionName: "approve",
        args: [spender as `0x${string}`, BigInt(0)],
      });
    } catch (revokeError) {
      const message =
        revokeError instanceof Error
          ? revokeError.message
          : "Failed to submit revoke transaction.";
      setError(message);
      setRevokeTarget(null);
    }
  }

  if (!isClient) return null;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Risk Monitor"
        title="Token Approvals"
        description="Scan ERC20 approvals and highlight risky allowances across your watchlist wallets."
      />

      {wallets.length === 0 ? (
        <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-sm text-muted-foreground shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
          Add wallets to your watchlist to scan approvals.
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <ShieldAlert className="h-4 w-4" />
                Total Approvals
              </div>
              <div className="mt-3 text-3xl font-bold">{summary.total}</div>
            </div>
            <div className="rounded-xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                Unlimited
              </div>
              <div className="mt-3 text-3xl font-bold text-red-500">
                {summary.unlimited}
              </div>
            </div>
            <div className="rounded-xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                High Risk
              </div>
              <div className="mt-3 text-3xl font-bold text-orange-500">
                {summary.high}
              </div>
            </div>
            <div className="rounded-xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                Normal
              </div>
              <div className="mt-3 text-3xl font-bold text-green-500">
                {summary.normal}
              </div>
            </div>
          </div>

          {isLoading && data.length === 0 ? (
            <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-sm text-muted-foreground shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
              <span className="animate-pulse">Scanning approvals...</span>
            </div>
          ) : (
            <div className="space-y-6">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-600">
                  {error}
                </div>
              )}
              {data.map((wallet) => (
                <div
                  key={wallet.address}
                  className="rounded-xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-[#0f151d]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 px-6 py-4 dark:border-white/10">
                    <div>
                      <p className="text-sm text-muted-foreground">Wallet</p>
                      <p className="font-medium">{shortAddress(wallet.address)}</p>
                    </div>
                    <div className="flex gap-2 text-xs text-muted-foreground">
                      <span>
                        Source{" "}
                        {wallet.source === "indexer+allowance"
                          ? "Indexer + current allowance"
                          : "RPC logs + current allowance"}
                      </span>
                      <span>Unlimited {wallet.summary.unlimited}</span>
                      <span>High {wallet.summary.high}</span>
                      <span>Normal {wallet.summary.normal}</span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    {wallet.approvals.length === 0 ? (
                      <div className="p-6 text-sm text-muted-foreground">
                        No approvals found in the scan range.
                      </div>
                    ) : (
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-black/10 bg-black/5 text-foreground/70 dark:border-white/10 dark:bg-white/5">
                          <tr>
                            <th className="px-6 py-3 font-medium">Token</th>
                            <th className="px-6 py-3 font-medium">Spender</th>
                            <th className="px-6 py-3 font-medium">Allowance</th>
                            <th className="px-6 py-3 font-medium">Risk</th>
                            <th className="px-6 py-3 font-medium">Reason</th>
                            <th className="px-6 py-3 text-right font-medium">Action</th>
                            <th className="px-6 py-3 text-right font-medium">Link</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/10 dark:divide-white/10">
                          {wallet.approvals.map((approval) => (
                            <tr key={`${approval.tokenAddress}-${approval.spender}`}>
                              <td className="px-6 py-4">
                                <div className="flex flex-col">
                                  <span className="font-medium">{approval.tokenSymbol}</span>
                                  <span className="text-xs text-muted-foreground font-mono">
                                    {shortAddress(approval.tokenAddress)}
                                  </span>
                                </div>
                              </td>
                              <td className="px-6 py-4 font-mono text-xs">
                                {shortAddress(approval.spender)}
                              </td>
                              <td className="px-6 py-4 font-mono">
                                {formatTokenAmount(approval.allowanceFormatted)}
                              </td>
                              <td className="px-6 py-4">
                                <span
                                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${riskColors[approval.riskLevel]}`}
                                >
                                  {approval.riskLevel}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-xs text-foreground/70">
                                {approval.riskReason}
                              </td>
                              <td className="px-6 py-4 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRevoke(
                                      approval.tokenAddress,
                                      approval.spender,
                                    )
                                  }
                                  disabled={isRevoking || isWaitingRevoke}
                                  className="rounded-md border border-black/10 px-3 py-1.5 text-xs font-medium transition hover:bg-black/[0.04] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:hover:bg-white/[0.06]"
                                >
                                  {revokeTarget?.tokenAddress ===
                                    approval.tokenAddress &&
                                  revokeTarget?.spender === approval.spender
                                    ? isRevoking || isWaitingRevoke
                                      ? "Revoking..."
                                      : "Submitted"
                                    : "Revoke"}
                                </button>
                              </td>
                              <td className="px-6 py-4 text-right">
                                <a
                                  href={approval.explorerUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[#1d4ed8] hover:underline dark:text-[#3b82f6]"
                                >
                                  View
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
