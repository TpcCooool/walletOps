/**
 * AggregatedTransactions — 聚合交易列表组件
 * AggregatedTransactions — aggregated transaction list component
 *
 * 从后端 API 批量获取所有关注钱包的交易历史，聚合并按时间倒序展示在统一表格中。
 * Batch fetches transaction history for all watched wallets from backend API,
 * aggregates and displays them in a unified table sorted by time (newest first).
 *
 * 主要用途：
 * Primarily used for:
 *  1. 仪表盘交易页展示所有关注钱包的最近交易汇总
 *     Dashboard transactions page displaying recent transaction summary
 *     for all watched wallets
 *  2. 区分交易方向（发送/接收），显示金额、方法名、链信息、交易状态等
 *     Distinguishes transaction direction (send/receive), displays amount,
 *     method name, chain info, transaction status, etc.
 *  3. 支持部分钱包加载失败时的错误提示（不中断整体列表）
 *     Supports error prompts for partial wallet load failures
 *     (without interrupting the overall list)
 *  4. 交易哈希与交易对手方均提供区块浏览器外链跳转
 *     Both transaction hash and counterparty provide block explorer
 *     external link jumps
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useChainId } from "wagmi";
import { useWalletStore } from "@/lib/store/use-wallet-store";
import { internalApi } from "@/lib/api/client";
import { useIsClient } from "@/hooks/use-is-client";
import { shortAddress, formatDateTime } from "@/lib/format";
import { ExternalLink, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { formatEther } from "viem";
import {
  getExplorerTxUrl,
  getNativeCurrencySymbolByChainId,
  getSupportedChainById,
} from "@/lib/chains";

/**
 * Etherscan 交易数据类型
 * Etherscan transaction data type
 *
 * 兼容 Etherscan / Blockscout 等主流区块浏览器 API 的交易记录格式。
 * Compatible with transaction record formats from mainstream block explorer
 * APIs like Etherscan / Blockscout.
 */
type EtherscanTransaction = {
  blockNumber: string;
  timeStamp: string;
  hash: string;
  from: string;
  to: string;
  value: string;
  isError: string;
  txreceipt_status: string;
  functionName: string;
  methodId?: string;
  input?: string;
  asset?: string;
  valueFormatted?: string;
  category?: string;
  contractAddress?: string | null;
};

/**
 * 单钱包交易数据类型
 * Single wallet transaction data type
 *
 * 后端 API 返回的单个钱包的交易列表数据。
 * Transaction list data for a single wallet returned by backend API.
 */
type WalletTxData = {
  chainId?: number;
  address: string;
  transactions: EtherscanTransaction[];
};

/**
 * 钱包交易加载失败记录类型
 * Wallet transaction load failure record type
 *
 * 记录某个钱包在加载交易时失败的详细信息（地址、标签、错误消息）。
 * Records detailed info of a wallet failure when loading transactions
 * (address, label, error message).
 */
type WalletTxLoadFailure = {
  address: string;
  label: string;
  message: string;
};

/**
 * 聚合后交易数据类型
 * Aggregated transaction data type
 *
 * 在 EtherscanTransaction 基础上扩展了钱包归属、交易方向等聚合字段。
 * Extends EtherscanTransaction with aggregated fields like wallet ownership,
 * transaction direction, etc.
 */
type AggregatedTx = EtherscanTransaction & {
  chainId: number;
  walletAddress: string;
  walletLabel: string;
  isOutbound: boolean;
};

/**
 * 错误消息提取函数
 * Error message extraction function
 *
 * 从任意类型的错误对象中安全地提取字符串类型的 error.message。
 * Safely extracts a string-type error.message from an error object of any type.
 *
 * 提取优先级：
 * Extraction priority:
 *  1. error 是对象且有 message 属性且 message 是非空字符串 → 返回 message
 *     error is object with message property and message is non-empty string → return message
 *  2. 其他所有情况 → 返回默认值 "Failed to fetch transactions"
 *     All other cases → return default "Failed to fetch transactions"
 *
 * @param {unknown} error - 任意类型的错误对象 / Error object of any type
 * @returns {string} 提取到的错误消息字符串 / Extracted error message string
 */
function getErrorMessage(error: unknown) {
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;

    if (typeof message === "string" && message) {
      return message;
    }
  }

  return "Failed to fetch transactions";
}

/**
 * 交易方法/类型识别函数
 * Transaction method/type identification function
 *
 * 根据交易数据的多个字段判断交易调用的方法名或交易类型，按优先级取最高可用值。
 * Determines the method name or transaction type called based on multiple fields
 * of the transaction data, taking the highest priority available value.
 *
 * 识别优先级（从高到低）：
 * Recognition priority (highest to lowest):
 *  1. category 字段（如 ERC20 Transfer / Approve / Mint 等预分类标签）
 *     category field (e.g. ERC20 Transfer / Approve / Mint etc. pre-classified tags)
 *  2. functionName 字段：取函数签名中括号前的部分（即函数名）
 *     functionName field: takes the part before parentheses in function signature (i.e. function name)
 *  3. methodId 字段：4 字节的函数选择器（methodId）
 *     methodId field: 4-byte function selector (methodId)
 *  4. input 字段：如 input 非空且非 "0x"，标记为 "Contract Call"
 *     input field: if input is non-empty and not "0x", mark as "Contract Call"
 *  5. 兜底：视为普通原生代币 "Transfer"
 *     Fallback: treated as regular native token "Transfer"
 *
 * @param {EtherscanTransaction} tx - 单笔交易数据 / Single transaction data
 * @returns {string} 识别出的方法名或交易类型 / Recognized method name or transaction type
 */
function getTxMethod(tx: EtherscanTransaction) {
  if (tx.category) {
    return tx.category;
  }

  if (tx.functionName) {
    return tx.functionName.split("(")[0] || tx.functionName;
  }

  if (tx.methodId && tx.methodId !== "0x") {
    return tx.methodId;
  }

  if (tx.input && tx.input !== "0x") {
    return "Contract Call";
  }

  return "Transfer";
}

/**
 * 获取交易对手方地址函数
 * Get counterparty address function
 *
 * 根据交易方向（isOutbound）返回交易的对手方地址。
 * Returns the counterparty address of the transaction based on
 * transaction direction (isOutbound).
 *
 * 判断逻辑：
 * Logic:
 *  - 转出交易（isOutbound = true）→ 对手方是接收方 to
 *    Outbound tx (isOutbound = true) → counterparty is recipient to
 *  - 转入交易（isOutbound = false）→ 对手方是发送方 from
 *    Inbound tx (isOutbound = false) → counterparty is sender from
 *
 * @param {AggregatedTx} tx - 聚合交易数据对象 / Aggregated transaction data object
 * @returns {string} 对手方地址 / Counterparty address
 */
function getCounterparty(tx: AggregatedTx) {
  return tx.isOutbound ? tx.to : tx.from;
}

/**
 * 交易金额格式化函数
 * Transaction amount formatting function
 *
 * 将交易金额格式化并保留 4 位小数，优先使用已格式化的 valueFormatted 字段。
 * Formats transaction amount keeping 4 decimal places, preferring the
 * pre-formatted valueFormatted field if available.
 *
 * 格式化策略：
 * Formatting strategy:
 *  1. 如存在 valueFormatted（通常是后端已按代币 decimals 格式化过）→ 直接返回
 *     If valueFormatted exists (usually backend-formatted per token decimals)
 *     → return directly
 *  2. 否则使用 viem formatEther 将 wei 单位转为 ETH 单位，保留 4 位小数
 *     Otherwise use viem formatEther to convert wei unit to ETH unit,
 *     keeping 4 decimal places
 *
 * @param {AggregatedTx} tx - 聚合交易数据对象 / Aggregated transaction data object
 * @returns {string} 格式化后的金额字符串（保留 4 位小数）/ Formatted amount string (4 decimals)
 */
function getTxAmount(tx: AggregatedTx) {
  if (tx.valueFormatted) {
    return tx.valueFormatted;
  }

  return Number(formatEther(BigInt(tx.value))).toFixed(4);
}

/**
 * AggregatedTransactions 渲染函数 — 聚合交易列表组件渲染
 * AggregatedTransactions render function — aggregated transaction list component rendering
 *
 * 完整的聚合交易列表功能，执行流程如下：
 * Complete aggregated transaction list feature, execution flow is as follows:
 *
 *  第一步：数据获取（useEffect）
 *  Step 1: Data fetching (useEffect)
 *   - 从 Zustand store 获取关注钱包列表（使用 useShallow 浅比较优化）
 *     Get watched wallet list from Zustand store (optimized with useShallow shallow comparison)
 *   - 遍历每个钱包调用后端 API /wallets/:address/transactions?chainId=...
 *     Iterate each wallet calling backend API /wallets/:address/transactions?chainId=...
 *   - 支持 AbortController 取消请求（组件卸载 / 依赖变化时）
 *     Supports AbortController request cancellation (on unmount / dependency change)
 *   - 单个钱包失败不中断整体流程，失败记录收集到 failedWallets 数组
 *     Single wallet failure does not interrupt whole flow,
 *     failure records are collected into failedWallets array
 *
 *  第二步：空状态 / 加载状态判断
 *  Step 2: Empty state / loading state determination
 *   - SSR 阶段（!isClient）返回 null
 *     SSR phase (!isClient) returns null
 *   - 无关注钱包 → 提示添加钱包到 watchlist
 *     No watched wallets → prompt to add wallets to watchlist
 *   - 首次加载中（isLoading 且无数据）→ 脉冲动画 "Loading transaction history..."
 *     First time loading (isLoading and no data) → pulsing "Loading transaction history..."
 *
 *  第三步：数据聚合与排序
 *  Step 3: Data aggregation and sorting
 *   - 将各钱包交易 flatMap 成单个数组，附加 chainId / walletAddress / walletLabel / isOutbound 字段
 *     flatMap wallet transactions into single array, appending
 *     chainId / walletAddress / walletLabel / isOutbound fields
 *   - 按 timeStamp 降序排列（最新交易在前）
 *     Sorted by timeStamp descending (newest first)
 *
 *  第四步：表格渲染
 *  Step 4: Table rendering
 *   表格列（从左到右）：
 *   Table columns (left to right):
 *   - Wallet: 钱包标签 + 缩写地址
 *     Wallet: wallet label + abbreviated address
 *   - Action: 发送（红色 Send）/ 接收（绿色 Receive）徽章 + 图标
 *     Action: Send (red) / Receive (green) badge + icon
 *   - Asset: 资产符号（fallback 为链原生代币）
 *     Asset: asset symbol (fallback to chain native token)
 *   - Amount: 金额（等宽字体，保留 4 位小数）
 *     Amount: amount (monospace font, 4 decimals)
 *   - Counterparty: 对手方缩写地址 + 区块浏览器跳转链接
 *     Counterparty: counterparty abbreviated address + block explorer link
 *   - Method: 方法名/交易类型（圆角小标签）
 *     Method: method name / tx type (rounded small tag)
 *   - Chain: 链名称
 *     Chain: chain name
 *   - Time: 格式化时间 + 交易哈希（含浏览器链接）
 *     Time: formatted time + tx hash (with explorer link)
 *   - Status: 成功（绿色）/ 失败（红色）状态
 *     Status: success (green) / failure (red) status
 *
 *  错误反馈：
 *  Error feedback:
 *   - 如有部分钱包加载失败，顶部显示红色警告框，列出失败钱包的标签和缩写地址
 *     If some wallets failed to load, red alert box shown at top listing
 *     failed wallet labels and abbreviated addresses
 */
export function AggregatedTransactions() {
  const isClient = useIsClient();
  const chainId = useChainId();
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
  const [data, setData] = useState<WalletTxData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [failedWallets, setFailedWallets] = useState<WalletTxLoadFailure[]>([]);

  useEffect(() => {
    if (!isClient) return;

    if (wallets.length === 0) return;

    let isCancelled = false;
    const abortController = new AbortController();

    const fetchTxs = async () => {
      setIsLoading(true);
      setError("");
      setFailedWallets([]);

      const results: WalletTxData[] = [];
      const failures: WalletTxLoadFailure[] = [];

      for (const wallet of wallets) {
        if (abortController.signal.aborted) {
          break;
        }

        try {
          const walletData = await internalApi.get(
            `/wallets/${wallet.address}/transactions?chainId=${chainId}`,
            { signal: abortController.signal },
          );
          results.push(walletData as unknown as WalletTxData);
        } catch (err: unknown) {
          if (abortController.signal.aborted) {
            break;
          }

          failures.push({
            address: wallet.address,
            label: wallet.label,
            message: getErrorMessage(err),
          });
        }
      }

      if (isCancelled) {
        return;
      }

      setData(results);
      setFailedWallets(failures);

      if (failures.length > 0) {
        setError(
          `Failed to fetch transactions for ${failures.length} wallet${
            failures.length === 1 ? "" : "s"
          }.`,
        );
      }

      if (!isCancelled) {
        setIsLoading(false);
      }
    };

    fetchTxs();

    return () => {
      isCancelled = true;
      abortController.abort();
    };
  }, [chainId, isClient, wallets]);

  if (!isClient) return null;

  if (wallets.length === 0) {
    return (
      <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-sm text-muted-foreground shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
        Add wallets to your watchlist to see their recent transactions.
      </div>
    );
  }

  if (isLoading && data.length === 0) {
    return (
      <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-sm text-muted-foreground shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
        <span className="animate-pulse">Loading transaction history...</span>
      </div>
    );
  }

  // Aggregate and sort transactions by timestamp (newest first)
  const allTxs: AggregatedTx[] = data.flatMap((walletData) => {
    const walletInfo = wallets.find(w => w.address.toLowerCase() === walletData.address.toLowerCase());
    return walletData.transactions.map(tx => ({
      ...tx,
      chainId: walletData.chainId ?? 1,
      walletAddress: walletData.address,
      walletLabel: walletInfo?.label || "Unknown",
      isOutbound: tx.from.toLowerCase() === walletData.address.toLowerCase(),
    }));
  }).sort((a, b) => Number(b.timeStamp) - Number(a.timeStamp));

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <p>{error}</p>
          {failedWallets.length > 0 && (
            <p className="mt-1 text-xs">
              {failedWallets
                .map((wallet) => `${wallet.label} (${shortAddress(wallet.address)})`)
                .join(", ")}
            </p>
          )}
        </div>
      )}
      
      <div className="rounded-xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
        <div className="overflow-x-auto">
          {allTxs.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No recent transactions found for your watched wallets.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-black/10 bg-black/5 text-foreground/70 dark:border-white/10 dark:bg-white/5">
                <tr>
                  <th className="px-6 py-3 font-medium">Wallet</th>
                  <th className="px-6 py-3 font-medium">Action</th>
                  <th className="px-6 py-3 font-medium">Asset</th>
                  <th className="px-6 py-3 font-medium">Amount</th>
                  <th className="px-6 py-3 font-medium">Counterparty</th>
                  <th className="px-6 py-3 font-medium">Method</th>
                  <th className="px-6 py-3 font-medium">Chain</th>
                  <th className="px-6 py-3 font-medium">Time</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10 dark:divide-white/10">
                {allTxs.map((tx) => (
                  <tr key={`${tx.walletAddress}-${tx.hash}`} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="font-medium">{tx.walletLabel}</span>
                        <span className="text-xs text-muted-foreground font-mono">{shortAddress(tx.walletAddress)}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {tx.isOutbound ? (
                        <span className="flex w-fit items-center gap-1 rounded bg-red-100 px-2 py-1 text-xs font-medium text-red-800 dark:bg-red-900/30 dark:text-red-300">
                          <ArrowUpRight className="h-3 w-3" /> Send
                        </span>
                      ) : (
                        <span className="flex w-fit items-center gap-1 rounded bg-green-100 px-2 py-1 text-xs font-medium text-green-800 dark:bg-green-900/30 dark:text-green-300">
                          <ArrowDownLeft className="h-3 w-3" /> Receive
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 font-medium">
                      {tx.asset ?? getNativeCurrencySymbolByChainId(tx.chainId)}
                    </td>
                    <td className="px-6 py-4 font-mono font-medium">
                      {getTxAmount(tx)}
                    </td>
                    <td className="px-6 py-4">
                      {(() => {
                        const counterparty = getCounterparty(tx);
                        const txExplorerUrl = getExplorerTxUrl(tx.chainId, tx.hash);
                        return txExplorerUrl ? (
                      <a
                        href={txExplorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 font-mono text-[#1d4ed8] hover:underline dark:text-[#3b82f6]"
                      >
                        {counterparty ? shortAddress(counterparty) : "Contract Creation"}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                        ) : (
                          <span className="font-mono">
                            {counterparty ? shortAddress(counterparty) : "Contract Creation"}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-6 py-4">
                      <span className="rounded bg-black/5 px-2 py-1 text-xs font-medium dark:bg-white/10">
                        {getTxMethod(tx)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-foreground/70">
                      {getSupportedChainById(tx.chainId)?.name ?? `Chain ${tx.chainId}`}
                    </td>
                    <td className="px-6 py-4 text-foreground/70">
                      <div className="flex flex-col gap-1">
                        <span>{formatDateTime(Number(tx.timeStamp) * 1000)}</span>
                        {(() => {
                          const txExplorerUrl = getExplorerTxUrl(tx.chainId, tx.hash);
                          return txExplorerUrl ? (
                            <a
                              href={txExplorerUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1 font-mono text-xs text-[#1d4ed8] hover:underline dark:text-[#3b82f6]"
                            >
                              {shortAddress(tx.hash)}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="font-mono text-xs">
                              {shortAddress(tx.hash)}
                            </span>
                          );
                        })()}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {tx.isError === "1" ? (
                        <span className="text-red-500 font-medium text-xs">Failed</span>
                      ) : (
                        <span className="text-green-500 font-medium text-xs">Success</span>
                      )}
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
