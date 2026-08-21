/**
 * wallets page — 钱包观察名单管理页面
 * wallets page — wallet watchlist management page
 *
 * 整个仪表盘的基础配置页面，用于管理用户想要监控的钱包地址列表（Watchlist）。
 * Foundational config page of the entire dashboard, used to manage the list of wallet addresses the user wants to monitor (Watchlist).
 * 主要功能：
 * Main features:
 *  1. 添加钱包：输入 EVM 地址 + 可选标签，自动校验地址格式和去重
 *     Add wallet: input EVM address + optional label, auto-validate address format and deduplicate
 *  2. 删除钱包：从观察名单中移除指定地址
 *     Remove wallet: remove specified address from watchlist
 *  3. 云端同步：通过 useWalletStore 从服务端加载和持久化钱包列表
 *     Cloud sync: load and persist wallet list from server via useWalletStore
 *  4. 快捷操作：一键复制地址、跳转区块链浏览器查看详情
 *     Quick actions: one-click copy address, jump to block explorer for details
 *  5. 实时余额：通过 WalletBalance 组件显示当前链上 ETH/原生代币余额
 *     Real-time balance: display current chain ETH/native token balance via WalletBalance component
 *
 * 未添加任何钱包时提供 Vitalik Buterin 等示例钱包快速体验。
 * When no wallets are added, provides demo wallets like Vitalik Buterin for quick experience.
 */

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

/**
 * 演示钱包列表 — 用于快速体验功能
 * Demo wallet list — for quick feature exploration
 *
 * 观察名单为空时显示的示例钱包按钮，点击可一键添加。
 * Demo wallet buttons shown when watchlist is empty, one-click add on click.
 */
const demoWallets = [
  {
    label: "Vitalik Buterin",
    address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  },
] as const;

/**
 * WalletsPage — 钱包观察名单页面主组件
 * WalletsPage — wallet watchlist page main component
 *
 * 管理钱包观察名单的完整 CRUD 交互：
 * Manages complete CRUD interactions for wallet watchlist:
 *  - 首次加载时从云端拉取已保存的钱包列表
 *    Pull saved wallet list from cloud on first load
 *  - 表单校验：地址非空、EVM 格式校验、去重检查
 *    Form validation: address non-empty, EVM format check, dedup check
 *  - 操作列：复制地址、浏览器打开、删除钱包
 *    Action column: copy address, open in explorer, delete wallet
 *  - 余额列：通过 Wagmi 实时读取当前链余额
 *    Balance column: read current chain balance in real-time via Wagmi
 */
export default function WalletsPage() {
  const {
    wallets,
    addWallet,
    removeWallet,
    loadWallets,
    hasLoaded,
    isLoading,
    loadError,
  } = useWalletStore();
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

  /**
   * 添加钱包表单提交处理器
   * Add wallet form submission handler
   *
   * 依次执行：清空旧错误 → 地址非空校验 → EVM 地址格式校验 →
   * Sequentially executes: clear old errors → address non-empty check → EVM address format check →
   * 观察名单去重校验 → 调用 store.addWallet 持久化 → 清空表单输入
   * watchlist dedup check → call store.addWallet to persist → clear form inputs
   *
   * @param e - 表单提交事件（用于阻止默认浏览器行为）
   * @param e - form submit event (used to prevent default browser behavior)
   */
  const handleAddWallet = async (e: React.SubmitEvent) => {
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

    if (
      wallets.some((w) => w.address.toLowerCase() === newAddress.toLowerCase())
    ) {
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

  /**
   * 复制文本到剪贴板工具函数
   * Utility function for copying text to clipboard
   *
   * 使用浏览器 Clipboard API 写入文本，失败时仅打印日志（不打断用户流程）。
   * Writes text using the browser Clipboard API. On failure, only logs error without interrupting user flow.
   * 后续可扩展为显示 Toast 提示复制结果。
   * Can be extended later to show Toast notification of copy result.
   *
   * @param text - 要复制的文本内容
   * @param text - text content to copy
   */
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
          <form
            onSubmit={handleAddWallet}
            className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start"
          >
            <div className="flex-1 space-y-2">
              <label htmlFor="address" className="text-sm font-medium">
                Address
              </label>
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
              <label htmlFor="label" className="text-sm font-medium">
                Label (Optional)
              </label>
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
          {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
          {isClient && wallets.length === 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">Try a demo wallet:</span>
              {demoWallets.map((demo) => (
                <button
                  key={demo.address}
                  type="button"
                  onClick={() => void addWallet(demo.address, demo.label)}
                  className="rounded-md border border-black/10 px-3 py-1.5 font-medium transition hover:bg-black/[0.04] dark:border-white/10 dark:hover:bg-white/[0.06]"
                >
                  + {demo.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="overflow-x-auto">
          {!isClient || (isLoading && !hasLoaded) ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Loading watchlist from cloud...
            </div>
          ) : loadError ? (
            <div className="p-8 text-center text-sm text-red-500">
              {loadError}
            </div>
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
                  <tr
                    key={wallet.address}
                    className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                  >
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                        {wallet.label}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-mono">
                      {shortAddress(wallet.address)}
                    </td>
                    <td className="px-6 py-4 text-foreground/70">
                      {new Date(wallet.addedAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 font-medium">
                      <WalletBalance
                        address={wallet.address as `0x${string}`}
                      />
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
