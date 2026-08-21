/**
 * QuickTransfer — 快速转账组件
 * QuickTransfer — quick transfer component
 *
 * 提供原生代币（ETH/BNB/MATIC 等）的快速转账表单，集成 wagmi 进行链上交易发送与状态跟踪。
 * Provides a quick transfer form for native tokens (ETH/BNB/MATIC etc.),
 * integrating wagmi for on-chain transaction sending and status tracking.
 *
 * 主要用途：
 * Primarily used for:
 *  1. 仪表盘概览页面提供快速转账功能，无需切换到钱包应用
 *     Dashboard overview page providing quick transfer functionality,
 *     no need to switch to wallet app
 *  2. 完整的交易生命周期管理：钱包签名 → 链上确认 → 成功/失败反馈
 *     Complete transaction lifecycle management: wallet signature →
 *     on-chain confirmation → success/failure feedback
 *  3. 输入校验（地址格式、必填项）与错误提示
 *     Input validation (address format, required fields) and error prompts
 */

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

/**
 * QuickTransfer 渲染函数 — 快速转账组件渲染
 * QuickTransfer render function — quick transfer component rendering
 *
 * 完整的原生代币转账功能组件，包含以下功能模块：
 * Complete native token transfer feature component, includes the following modules:
 *
 *  表单输入区：
 *  Form input area:
 *   - 接收地址输入：校验 EIP-55 地址格式（viem isAddress），自动 trim 空格
 *     Recipient address input: validates EIP-55 address format
 *     (viem isAddress), auto trims whitespace
 *   - 转账金额输入：number 类型，使用 parseEther 转换为 wei 单位
 *     Transfer amount input: number type, converted to wei unit using parseEther
 *
 *  交易状态流转（wagmi hooks）：
 *  Transaction state flow (wagmi hooks):
 *   - useSendTransaction: 发起交易，返回 tx hash、签名中状态(isPending)、错误信息
 *     useSendTransaction: initiates transaction, returns tx hash,
 *     signing state (isPending), error info
 *   - useWaitForTransactionReceipt: 等待链上确认，返回确认中状态(isConfirming)、成功状态(isSuccess)
 *     useWaitForTransactionReceipt: waits for on-chain confirmation,
 *     returns confirming state (isConfirming), success state (isSuccess)
 *
 *  按钮状态文案：
 *  Button status text:
 *   - 钱包签名中 → "Confirming in Wallet..."
 *     Wallet signing → "Confirming in Wallet..."
 *   - 链上确认中 → "Waiting for network..."
 *     On-chain confirming → "Waiting for network..."
 *   - 可发送 → "Send Transaction"
 *     Ready to send → "Send Transaction"
 *
 *  结果反馈区：
 *  Result feedback area:
 *   - 错误提示：红色警告框，显示错误信息（取第一行，避免过长）
 *     Error prompt: red alert box, displays error message
 *     (takes first line, avoids being too long)
 *   - 成功提示：绿色成功框，显示交易哈希（带区块浏览器链接，如果可用）
 *     Success prompt: green success box, displays transaction hash
 *     (with block explorer link if available)
 */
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
