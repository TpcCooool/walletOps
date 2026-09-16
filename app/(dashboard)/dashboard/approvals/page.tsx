/**
 * approvals page — ERC20 授权风险监控页面
 * approvals page — ERC20 approval risk monitoring page
 *
 * 核心安全功能页面，用于扫描监控钱包中 ERC20 代币的授权（Allowance）情况，
 * 识别无限授权等高风险授权，并支持一键链上撤销授权。
 * Core security feature page for scanning ERC20 token approvals (Allowances) in watched wallets,
 * identifying high-risk approvals like unlimited allowances, and supporting one-click on-chain revocation.
 * 主要功能：
 * Main features:
 *  1. 多链授权扫描：支持切换不同主网链扫描授权数据
 *     Multi-chain approval scan: support switching different mainnet chains for approval data
 *  2. 风险分级：将授权分为 unlimited/high/normal 三级并按颜色区分
 *     Risk grading: classify approvals into unlimited/high/normal levels with color coding
 *  3. 批量汇总：聚合所有监控钱包的授权统计数据
 *     Batch summary: aggregate approval statistics for all watched wallets
 *  4. 链上撤销：通过 wagmi writeContract 调用 ERC20 approve(0) 撤销授权
 *     On-chain revocation: call ERC20 approve(0) via wagmi writeContract to revoke approvals
 *
 * MVP 版本扫描范围：当前持币 + 已知风险 Spender 列表，非全量历史事件索引。
 * MVP scan scope: current token holdings + known risk Spender list, not full historical event indexing.
 */

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { PageHeader } from "@/components/ui/page-header";
import { useWalletStore } from "@/lib/store/use-wallet-store";
import { internalApi } from "@/lib/api/client";
import { useIsClient } from "@/hooks/use-is-client";
import { shortAddress, formatTokenAmount } from "@/lib/format";
import { ExternalLink, ShieldAlert } from "lucide-react";
import { erc20Abi } from "viem";
import {
  useAccount,
  useChainId,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { getSupportedChainById, mainnetChains } from "@/lib/chains";
import {
  canRevokeScannedApproval,
  createApprovalRevokeRequest,
  selectApprovalScanWallets,
  type ApprovalScanMode,
} from "@/lib/approval-ui";

/**
 * 单条授权记录数据结构 — ApprovalRow
 * Single approval record data structure — ApprovalRow
 *
 * 描述某个钱包对某个 Token 合约向特定 Spender 授予的授权额度和风险评估。
 * Describes the approval amount and risk assessment granted by a wallet to a specific Spender for a Token contract.
 */
type ApprovalRow = {
  tokenAddress: string;
  tokenSymbol: string;
  tokenDecimals: number;
  spender: string;
  spenderLabel: string;
  allowanceRaw: string;
  allowanceFormatted: string;
  riskLevel: "unlimited" | "high" | "normal";
  riskReason: string;
  explorerUrl: string;
};

/**
 * 单个钱包授权扫描结果数据结构 — WalletApprovals
 * Single wallet approval scan result data structure — WalletApprovals
 *
 * 包含特定钱包在特定链上的完整授权扫描结果、扫描元信息和汇总数据。
 * Contains complete approval scan results, scan metadata and summary data for a specific wallet on a specific chain.
 */
type WalletApprovalsBase = {
  requestId?: string;
  address: string;
  chainId: number;
  network: string;
  coverageNotice: string;
  scannedTokens: number;
  checkedSpenders: Array<{
    address: string;
    label: string;
  }>;
  approvals: ApprovalRow[];
  summary: {
    total: number;
    unlimited: number;
    high: number;
    normal: number;
  };
};

type KnownWalletApprovals = WalletApprovalsBase & {
  scanMode: "known";
  source: "alchemy_token_balances+known_spenders+allowance";
};

type HistoryTokenCoverage = {
  tokenAddress: string;
  status: "complete" | "partial";
  candidateTruncated: boolean;
  spendersTruncated: boolean;
  discoveredCandidateCount: number;
  queriedDiscoveredCandidateCount: number;
  requestedRange: { fromBlock: string; toBlock: string };
  completedThroughBlock: string | null;
  discoveredSpenderCount: number;
  error: {
    code: string;
    message: string;
    failedFromBlock: string;
    failedToBlock: string;
    attempts: number;
  } | null;
};

type HistoryCoverage = {
  status: "complete" | "partial";
  requestedRange: { fromBlock: string; toBlock: string };
  safeHead: string;
  completedThroughBlock: string | null;
  scannedTokenCount: number;
  cappedTokenCount: number;
  discoveredTokenSpenderPairCount: number;
  discoveredCandidateCount: number;
  queriedDiscoveredCandidateCount: number;
  spendersTruncated: boolean;
  completedTokenCount: number;
  partialTokenCount: number;
  tokens: HistoryTokenCoverage[];
};

type HistoryWalletApprovals = WalletApprovalsBase & {
  scanMode: "history";
  source: "alchemy_token_balances+approval_logs+known_spenders+allowance";
  historyCoverage: HistoryCoverage;
};

type WalletApprovals = KnownWalletApprovals | HistoryWalletApprovals;

/**
 * 风险等级对应的 Tailwind 样式映射
 * Tailwind style mapping corresponding to risk levels
 *
 * unlimited: 红色警示（无限授权）
 * unlimited: red warning (unlimited approval)
 * high: 橙色警示（高额授权）
 * high: orange warning (high amount approval)
 * normal: 绿色（正常额度）
 * normal: green (normal amount)
 */
const riskColors: Record<ApprovalRow["riskLevel"], string> = {
  unlimited: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  high: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300",
  normal: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
};

/**
 * ApprovalsPage — 授权风险监控页面主组件
 * ApprovalsPage — approval risk monitoring page main component
 *
 * 管理整个授权监控页面的状态和交互，包括：
 * Manages the state and interactions of the entire approval monitoring page, including:
 *  - 目标链选择（默认跟随钱包连接链，可手动切换）
 *    Target chain selection (defaults to wallet-connected chain, manually switchable)
 *  - 调用后端 API 批量扫描所有监控钱包的授权数据
 *    Call backend API to batch-scan approval data for all watched wallets
 *  - 聚合统计所有钱包的授权风险分布
 *    Aggregate statistics of approval risk distribution across all wallets
 *  - 处理链上撤销授权交易（approve to zero）
 *    Handle on-chain revocation transactions (approve to zero)
 *
 * 支持取消请求（AbortController）避免链切换时的竞态条件。
 * Supports request cancellation (AbortController) to avoid race conditions during chain switches.
 */
export default function ApprovalsPage() {
  const isClient = useIsClient();
  const connectedChainId = useChainId();
  const { address: connectedAddress } = useAccount();
  // Scan target chain. Defaults to the connected wallet's chain, but the user
  // can override it with the chain selector to inspect any supported chain
  // without connecting (or switching) a wallet.
  const [selectedChainId, setSelectedChainId] =
    useState<number>(connectedChainId);
  const chainId = selectedChainId;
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
  const [data, setData] = useState<WalletApprovals[]>([]);
  const [loadingScan, setLoadingScan] = useState<{
    mode: ApprovalScanMode;
    walletAddress: string | null;
  } | null>(null);
  const [error, setError] = useState("");
  const activeScanControllerRef = useRef<AbortController | null>(null);
  const scanGenerationRef = useRef(0);
  const [revokeTarget, setRevokeTarget] = useState<{
    scannedOwner: string;
    scannedChainId: number;
    tokenAddress: string;
    spender: string;
  } | null>(null);
  const { writeContractAsync, data: revokeHash, isPending: isRevoking } =
    useWriteContract();
  const { isLoading: isWaitingRevoke } = useWaitForTransactionReceipt({
    hash: revokeHash,
  });

  const runApprovalsScan = useCallback(
    async (mode: ApprovalScanMode, historyTargetAddress?: string) => {
      if (!isClient || wallets.length === 0) return;

      const scanWallets = selectApprovalScanWallets(
        wallets,
        mode,
        historyTargetAddress,
      );
      if (scanWallets.length === 0) return;

      activeScanControllerRef.current?.abort();
      const abortController = new AbortController();
      const scanGeneration = scanGenerationRef.current + 1;
      activeScanControllerRef.current = abortController;
      scanGenerationRef.current = scanGeneration;
      setLoadingScan({
        mode,
        walletAddress: historyTargetAddress ?? null,
      });
      setError("");

      if (mode === "known") {
        // A chain/watchlist change must not leave results from the old target
        // visible while the new automatic fast scan is running.
        setData([]);
      }

      try {
        const responses = await Promise.all(
          scanWallets.map((wallet) =>
            internalApi
              .get(
                `/wallets/${wallet.address}/approvals?chainId=${chainId}&mode=${mode}`,
                { signal: abortController.signal },
              )
              .then((payload) => payload as unknown as WalletApprovals),
          ),
        );

        if (
          abortController.signal.aborted ||
          scanGenerationRef.current !== scanGeneration
        ) {
          return;
        }
        if (mode === "known") {
          setData(responses);
        } else {
          const responseByAddress = new Map(
            responses.map((response) => [response.address.toLowerCase(), response]),
          );
          setData((current) =>
            current.map(
              (wallet) =>
                responseByAddress.get(wallet.address.toLowerCase()) ?? wallet,
            ),
          );
        }
      } catch (err) {
        if (
          abortController.signal.aborted ||
          scanGenerationRef.current !== scanGeneration
        ) {
          return;
        }
        const message =
          err && typeof err === "object" && "message" in err
            ? String((err as { message: string }).message)
            : "Failed to scan approvals.";
        setError(message);
      } finally {
        if (scanGenerationRef.current === scanGeneration) {
          activeScanControllerRef.current = null;
          setLoadingScan(null);
        }
      }
    },
    [chainId, isClient, wallets],
  );

  useEffect(() => {
    if (!isClient) return;

    if (wallets.length === 0) {
      activeScanControllerRef.current?.abort();
      activeScanControllerRef.current = null;
      scanGenerationRef.current += 1;
      return;
    }

    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        return runApprovalsScan("known");
      }
    });

    return () => {
      cancelled = true;
      activeScanControllerRef.current?.abort();
    };
  }, [isClient, runApprovalsScan, wallets.length]);

  /**
   * 授权风险汇总数据 — 聚合所有钱包的统计结果
   * Approval risk summary data — aggregates statistics from all wallets
   *
   * 计算 total / unlimited / high / normal 四类授权的总数，
   * 用于展示页面顶部的风险统计卡片。
   * Calculates total counts for four categories: total/unlimited/high/normal approvals,
   * used to display the risk summary cards at the top of the page.
   */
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

  /**
   * 撤销授权处理器 — 发起 approve(spender, 0) 链上交易
   * Revocation handler — initiates approve(spender, 0) on-chain transaction
   *
   * 调用 wagmi useWriteContract 的 writeContractAsync，
   * 将指定 Token 对指定 Spender 的授权额度设置为 0。
   * Calls wagmi useWriteContract's writeContractAsync,
   * setting the approval amount of the specified Token to the specified Spender to 0.
   * 交易提交后会自动等待交易确认（useWaitForTransactionReceipt）。
   * After submission, automatically waits for transaction confirmation (useWaitForTransactionReceipt).
   *
   * @param tokenAddress - 要撤销授权的 ERC20 Token 合约地址
   * @param tokenAddress - ERC20 Token contract address to revoke approval from
   * @param spender - 要撤销授权的 Spender 地址
   * @param spender - Spender address to revoke approval from
   */
  async function handleRevoke(
    scannedOwner: string,
    scannedChainId: number,
    tokenAddress: string,
    spender: string,
  ) {
    const revokeRequest = createApprovalRevokeRequest({
      scannedOwner,
      connectedOwner: connectedAddress,
      scannedChainId,
      connectedChainId,
      tokenAddress,
      spender,
    });
    const scannedChainName =
      getSupportedChainById(scannedChainId)?.name ?? `Chain ${scannedChainId}`;

    if (!revokeRequest) {
      setError(
        `Connect ${shortAddress(scannedOwner)} on ${scannedChainName} before revoking this approval.`,
      );
      return;
    }

    try {
      setError("");
      setRevokeTarget({ scannedOwner, scannedChainId, tokenAddress, spender });
      await writeContractAsync({
        chainId: revokeRequest.chainId,
        address: revokeRequest.address as `0x${string}`,
        abi: erc20Abi,
        functionName: "approve",
        args: [revokeRequest.spender as `0x${string}`, BigInt(0)],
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
        description={`Check current ERC20 allowances for watched wallets on ${chainName}. Fast known-spender checks run automatically; bounded historical discovery is opt-in.`}
      />

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-muted-foreground">
          Scan chain:
        </span>
        {mainnetChains.map((chain) => (
          <button
            key={chain.id}
            type="button"
            onClick={() => setSelectedChainId(chain.id)}
            className={[
              "rounded-full border px-3 py-1.5 text-sm font-medium transition",
              selectedChainId === chain.id
                ? "border-[#1d4ed8] bg-[#1d4ed8] text-white"
                : "border-black/10 text-foreground/70 hover:bg-black/[0.04] dark:border-white/10 dark:hover:bg-white/[0.06]",
            ].join(" ")}
          >
            {chain.name}
          </button>
        ))}
      </div>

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

          <div className="rounded-xl border border-amber-300/60 bg-amber-50/70 p-5 text-sm text-amber-900 shadow-sm dark:border-amber-400/30 dark:bg-amber-950/20 dark:text-amber-100">
            <div>
              <div className="max-w-3xl">
                <h2 className="font-semibold">Bounded scan scope</h2>
                <p className="mt-2">
                  Automatic scans check current allowances for current non-zero
                  balance tokens against configured known spenders. Historical
                  discovery additionally searches a bounded Approval-log range
                  for those same tokens; it is not a wallet-wide index.
                </p>
                <p className="mt-2">
                  Network: {chainName}. Changing the chain or watchlist cancels
                  the client wait for the old request and starts a new fast
                  known-spender scan. Run historical discovery from a specific
                  wallet card so one click maps to one rate-limited request.
                </p>
              </div>
            </div>
          </div>

          {loadingScan !== null && data.length === 0 ? (
            <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-sm text-muted-foreground shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
              <span className="animate-pulse">
                {loadingScan.mode === "history"
                  ? "Discovering bounded approval history..."
                  : "Scanning known spenders..."}
              </span>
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
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                        <span>
                          {wallet.scanMode === "history"
                            ? "Source bounded logs + known spenders + current allowance"
                            : "Source current token balances + known spenders"}
                        </span>
                        <span>Tokens {wallet.scannedTokens}</span>
                        <span>Known spenders {wallet.checkedSpenders.length}</span>
                        <span>Unlimited {wallet.summary.unlimited}</span>
                        <span>High {wallet.summary.high}</span>
                        <span>Normal {wallet.summary.normal}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void runApprovalsScan("history", wallet.address)
                        }
                        disabled={loadingScan !== null}
                        className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-amber-300 dark:text-amber-950 dark:hover:bg-amber-200"
                      >
                        {loadingScan?.mode === "history" &&
                        loadingScan.walletAddress?.toLowerCase() ===
                          wallet.address.toLowerCase()
                          ? "Discovering history..."
                          : "Historical discovery"}
                      </button>
                    </div>
                  </div>
                  <div className="border-b border-black/10 px-6 py-3 text-xs text-muted-foreground dark:border-white/10">
                    {wallet.coverageNotice}
                  </div>
                  {wallet.scanMode === "history" && (
                    <div
                      className={[
                        "border-b px-6 py-4 text-xs dark:border-white/10",
                        wallet.historyCoverage.status === "partial"
                          ? "border-amber-300/60 bg-amber-50/70 text-amber-900 dark:bg-amber-950/20 dark:text-amber-100"
                          : "border-emerald-300/60 bg-emerald-50/70 text-emerald-900 dark:bg-emerald-950/20 dark:text-emerald-100",
                      ].join(" ")}
                    >
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <span className="font-semibold uppercase tracking-wide">
                          History {wallet.historyCoverage.status}
                        </span>
                        <span>
                          Requested blocks {wallet.historyCoverage.requestedRange.fromBlock}
                          –{wallet.historyCoverage.requestedRange.toBlock}
                        </span>
                        <span>
                          Completed through {wallet.historyCoverage.completedThroughBlock ?? "not available"}
                        </span>
                        <span>
                          Tokens {wallet.historyCoverage.scannedTokenCount} scanned
                          {wallet.historyCoverage.cappedTokenCount > 0
                            ? ` / ${wallet.historyCoverage.cappedTokenCount} capped`
                            : ""}
                        </span>
                        <span>
                          New candidates {wallet.historyCoverage.discoveredCandidateCount}
                        </span>
                      </div>
                      {wallet.historyCoverage.status === "partial" && (
                        <p className="mt-2">
                          Results still show confirmed current allowances, but
                          history coverage is partial
                          {wallet.historyCoverage.partialTokenCount > 0
                            ? ` for ${wallet.historyCoverage.partialTokenCount} token(s)`
                            : ""}
                          {wallet.historyCoverage.spendersTruncated
                            ? "; additional spender candidates were truncated"
                            : ""}
                          {wallet.historyCoverage.cappedTokenCount > 0
                            ? "; some current tokens were outside the history token cap"
                            : ""}
                          .
                        </p>
                      )}
                    </div>
                  )}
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
                                <div className="flex flex-col">
                                  <span className="font-sans font-medium">
                                    {approval.spenderLabel}
                                  </span>
                                  <span>{shortAddress(approval.spender)}</span>
                                </div>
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
                                      wallet.address,
                                      wallet.chainId,
                                      approval.tokenAddress,
                                      approval.spender,
                                    )
                                  }
                                  disabled={
                                    isRevoking ||
                                    isWaitingRevoke ||
                                    !canRevokeScannedApproval({
                                      scannedOwner: wallet.address,
                                      connectedOwner: connectedAddress,
                                      scannedChainId: wallet.chainId,
                                      connectedChainId,
                                    })
                                  }
                                  title={
                                    canRevokeScannedApproval({
                                      scannedOwner: wallet.address,
                                      connectedOwner: connectedAddress,
                                      scannedChainId: wallet.chainId,
                                      connectedChainId,
                                    })
                                      ? "Revoke this approval from the connected owner wallet."
                                      : `Connect ${shortAddress(wallet.address)} on ${wallet.network} to revoke.`
                                  }
                                  className="rounded-md border border-black/10 px-3 py-1.5 text-xs font-medium transition hover:bg-black/[0.04] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:hover:bg-white/[0.06]"
                                >
                                  {revokeTarget?.scannedOwner.toLowerCase() ===
                                    wallet.address.toLowerCase() &&
                                  revokeTarget?.scannedChainId === wallet.chainId &&
                                  revokeTarget?.tokenAddress ===
                                    approval.tokenAddress &&
                                  revokeTarget?.spender === approval.spender
                                    ? isRevoking || isWaitingRevoke
                                      ? "Revoking..."
                                      : "Submitted"
                                    : canRevokeScannedApproval({
                                          scannedOwner: wallet.address,
                                          connectedOwner: connectedAddress,
                                          scannedChainId: wallet.chainId,
                                          connectedChainId,
                                        })
                                      ? "Revoke"
                                      : "Connect owner"}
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
