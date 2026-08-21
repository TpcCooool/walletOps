/**
 * tokens page — 多钱包代币持仓总览页面
 * tokens page — multi-wallet token holdings overview page
 *
 * 以跨钱包聚合的视角展示当前链上所有监控钱包的 ERC20 代币持仓情况，
 * 并集成垃圾代币风险检测和过滤功能。
 * Displays ERC20 token holdings of all watched wallets on the current chain from a cross-wallet aggregated perspective,
 * integrating spam token risk detection and filtering.
 * 主要功能：
 * Main features:
 *  1. 调用 Alchemy API 批量获取各钱包的代币余额
 *     Call Alchemy API to batch-fetch token balances for each wallet
 *  2. 跨钱包聚合统计：按 Token 合约汇总总持仓量和持有钱包数
 *     Cross-wallet aggregation: sum total holdings and wallet holding count by Token contract
 *  3. 三级风险分级：safe / warning / spam，按权重排序显示
 *     Three-level risk grading: safe/warning/spam, sorted by weight
 *  4. 垃圾代币过滤：默认隐藏 spam 级别代币，可手动开关显示
 *     Spam token filter: hide spam-level tokens by default, manually toggle display
 *  5. 双视图布局：汇总列表 + 按钱包分组的明细视图
 *     Dual-view layout: aggregated list + wallet-grouped detail view
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useChainId } from "wagmi";
import { PageHeader } from "@/components/ui/page-header";
import { internalApi } from "@/lib/api/client";
import { getSupportedChainById } from "@/lib/chains";
import { formatTokenAmount, shortAddress } from "@/lib/format";
import { useWalletStore } from "@/lib/store/use-wallet-store";
import { useIsClient } from "@/hooks/use-is-client";

/**
 * 代币风险等级枚举类型
 * Token risk level enum type
 *
 * safe: 正常代币
 * safe: normal token
 * warning: 可疑代币
 * warning: suspicious token
 * spam: 垃圾/空投代币（默认隐藏）
 * spam: spam/airdrop token (hidden by default)
 */
type TokenRiskLevel = "safe" | "warning" | "spam";

/**
 * 单钱包单条代币持仓记录数据结构
 * Single wallet single token holding record data structure
 *
 * 描述某特定钱包在某链上持有的某 ERC20 代币的余额和风险评估信息。
 * Describes the balance and risk assessment info of a certain ERC20 token held by a specific wallet on a chain.
 */
type TokenBalance = {
  name: string;
  symbol: string;
  contractAddress: string;
  decimals: number;
  rawBalance: string;
  formattedBalance: string;
  logo: string | null;
  riskLevel: TokenRiskLevel;
  riskReasons: string[];
};

/**
 * 单个钱包的代币扫描结果数据结构
 * Token scan result structure for a single wallet
 */
type WalletTokens = {
  chainId: number;
  network: string;
  source: string;
  address: string;
  tokens: TokenBalance[];
};

/**
 * 跨钱包聚合后的代币统计数据结构
 * Aggregated token statistics data structure across wallets
 *
 * 按 Token 合约地址聚合后的统计数据，包含总持仓量、
 * 持有钱包数和合并后的最高风险级别。
 * Aggregated statistics by Token contract address, including total holdings,
 * wallet count and merged highest risk level.
 */
type AggregatedToken = {
  contractAddress: string;
  symbol: string;
  name: string;
  totalBalance: number;
  walletsHolding: number;
  riskLevel: TokenRiskLevel;
  riskReasons: string[];
};

/**
 * 风险等级权重映射 — 用于排序和聚合升级
 * Risk level weight mapping — for sorting and aggregation escalation
 *
 * 当同一代币在不同钱包中有不同风险级别时，取权重最高的作为聚合后结果。
 * When the same token has different risk levels in different wallets, take the highest weight as aggregated result.
 */
const riskWeight: Record<TokenRiskLevel, number> = {
  safe: 0,
  warning: 1,
  spam: 2,
};

/**
 * 合并代币风险原因去重工具函数
 * Utility function for deduplicating and merging token risk reasons
 *
 * 使用 Set 对两个风险原因数组取并集，消除重复原因。
 * Uses Set to take union of two risk reason arrays, eliminating duplicate reasons.
 *
 * @param current - 现有风险原因数组
 * @param current - existing risk reasons array
 * @param next - 要新增的风险原因数组
 * @param next - new risk reasons array to add
 * @returns 去重合并后的原因数组
 * @returns deduplicated merged reasons array
 */
function mergeReasons(current: string[], next: string[]) {
  return Array.from(new Set([...current, ...next]));
}

/**
 * RiskBadge — 代币风险等级徽章组件
 * RiskBadge — token risk level badge component
 *
 * 根据风险等级渲染不同颜色的徽章，safe 等级不渲染任何内容。
 * Renders badges of different colors based on risk level. safe level renders nothing.
 * 鼠标悬停时通过 title 属性显示所有风险原因详情。
 * On mouse hover, displays all risk reason details via title attribute.
 *
 * @param level - 代币风险等级
 * @param level - token risk level
 * @param reasons - 风险原因列表（用于 tooltip）
 * @param reasons - risk reasons list (for tooltip)
 */
function RiskBadge({ level, reasons }: { level: TokenRiskLevel; reasons: string[] }) {
  if (level === "safe") {
    return null;
  }

  const label = level === "spam" ? "Spam" : "Warning";
  const className =
    level === "spam"
      ? "bg-red-100 text-red-700 ring-red-200 dark:bg-red-950/50 dark:text-red-200 dark:ring-red-900/70"
      : "bg-amber-100 text-amber-800 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:ring-amber-900/70";

  return (
    <span
      title={reasons.join("\n") || label}
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${className}`}
    >
      {label}
    </span>
  );
}

/**
 * TokensPage — 代币持仓总览页面主组件
 * TokensPage — token holdings overview page main component
 *
 * 管理代币持仓页面的完整状态和数据流：
 * Manages complete state and data flow of the token holdings page:
 *  - 监听链 ID 或监控钱包变化触发批量数据拉取
 *    Trigger batch data fetch on chain ID or watched wallet changes
 *  - 聚合跨钱包代币数据并按风险+余额排序
 *    Aggregate cross-wallet token data and sort by risk + balance
 *  - 控制 spam 代币的显示/隐藏过滤
 *    Control show/hide filter for spam tokens
 *  - 渲染汇总列表 + 按钱包拆分的双栏布局
 *    Render aggregated list + per-wallet split dual-column layout
 */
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
  const [showSpamTokens, setShowSpamTokens] = useState(false);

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
            .then((res) => res as unknown as WalletTokens),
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

  /**
   * 聚合后的代币列表 — 按合约跨钱包合并
   * Aggregated token list — merged across wallets by contract
   *
   * 将各钱包的代币持仓按合约地址聚合，计算总余额和持有钱包数，
   * 风险等级取最高权重值（spam > warning > safe），
   * 最终按「风险升序 + 余额降序」排序。
   * Aggregates token holdings from each wallet by contract address, calculates total balance and holding wallet count,
   * risk level takes highest weight value (spam > warning > safe),
   * finally sorted by "risk ascending + balance descending".
   */
  const aggregatedList = useMemo(() => {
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
            riskLevel: token.riskLevel,
            riskReasons: token.riskReasons,
          };
        }

        acc[key].totalBalance += Number(token.formattedBalance);
        acc[key].walletsHolding += 1;

        if (riskWeight[token.riskLevel] > riskWeight[acc[key].riskLevel]) {
          acc[key].riskLevel = token.riskLevel;
        }

        acc[key].riskReasons = mergeReasons(acc[key].riskReasons, token.riskReasons);
      });
      return acc;
    }, {} as Record<string, AggregatedToken>);

    return Object.values(aggregatedTokens).sort((a, b) => {
      if (riskWeight[a.riskLevel] !== riskWeight[b.riskLevel]) {
        return riskWeight[a.riskLevel] - riskWeight[b.riskLevel];
      }

      return b.totalBalance - a.totalBalance;
    });
  }, [data]);

  /**
   * 风险等级数量统计 — 用于显示风险筛选汇总
   * Risk level count stats — for displaying risk filter summary
   *
   * 统计聚合列表中 safe/warning/spam 三个等级的代币数量，
   * 显示在页面顶部筛选栏帮助用户快速了解持仓结构。
   * Counts token quantities in three levels: safe/warning/spam in aggregated list,
   * displayed in the top filter bar to help users quickly understand holding structure.
   */
  const riskSummary = useMemo(
    () =>
      aggregatedList.reduce(
        (summary, token) => ({
          ...summary,
          [token.riskLevel]: summary[token.riskLevel] + 1,
        }),
        { safe: 0, warning: 0, spam: 0 } as Record<TokenRiskLevel, number>,
      ),
    [aggregatedList],
  );

  /**
   * 当前可见的聚合代币列表 — 应用 spam 过滤开关
   * Currently visible aggregated token list — applies spam filter toggle
   *
   * showSpamTokens=false（默认）时过滤掉所有 spam 级别代币，
   * true 时原样展示全部聚合结果。
   * When showSpamTokens=false (default), filter out all spam-level tokens;
   * when true, show all aggregated results as-is.
   */
  const visibleAggregatedList = showSpamTokens
    ? aggregatedList
    : aggregatedList.filter((token) => token.riskLevel !== "spam");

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
        <>
          <div className="flex flex-col gap-3 rounded-xl border border-black/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#0f151d] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">Risk filter:</span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                {riskSummary.safe} Safe
              </span>
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                {riskSummary.warning} Warning
              </span>
              <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700 dark:bg-red-950/50 dark:text-red-200">
                {riskSummary.spam} Spam
              </span>
            </div>
            {riskSummary.spam > 0 ? (
              <button
                type="button"
                onClick={() => setShowSpamTokens((value) => !value)}
                className="text-left text-sm font-medium text-[#1d4ed8] transition hover:text-[#1e40af] sm:text-right"
              >
                {showSpamTokens
                  ? "Hide spam tokens"
                  : `${riskSummary.spam} spam token${riskSummary.spam === 1 ? "" : "s"} hidden · Show all`}
              </button>
            ) : null}
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-1">
              <div>
                <h2 className="text-lg font-semibold">Current-chain Assets</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Network: {chainName}
                </p>
              </div>
              <div className="rounded-xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
                {visibleAggregatedList.length === 0 ? (
                  <div className="p-6 text-sm text-muted-foreground">
                    {aggregatedList.length === 0
                      ? "No ERC20 token balances found on this chain."
                      : "Only hidden spam tokens were found on this chain."}
                  </div>
                ) : (
                  <ul className="divide-y divide-black/10 dark:divide-white/10">
                    {visibleAggregatedList.map((token) => (
                      <li
                        key={token.contractAddress}
                        className="flex items-center justify-between gap-4 p-4"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate font-medium">{token.symbol}</p>
                            <RiskBadge
                              level={token.riskLevel}
                              reasons={token.riskReasons}
                            />
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {token.name} - {shortAddress(token.contractAddress)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Across {token.walletsHolding} wallet(s)
                          </p>
                        </div>
                        <p className="shrink-0 font-mono font-medium">
                          {formatTokenAmount(token.totalBalance, 2)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="space-y-6 lg:col-span-2">
              <h2 className="text-lg font-semibold">Wallet Breakdown</h2>
              {error && <p className="text-sm text-red-500">{error}</p>}

              <div className="grid gap-4 sm:grid-cols-2">
                {data.map((walletData) => {
                  const walletInfo = wallets.find(
                    (wallet) =>
                      wallet.address.toLowerCase() === walletData.address.toLowerCase(),
                  );
                  const visibleTokens = showSpamTokens
                    ? walletData.tokens
                    : walletData.tokens.filter((token) => token.riskLevel !== "spam");

                  return (
                    <div
                      key={walletData.address}
                      className="rounded-xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0f151d]"
                    >
                      <div className="mb-4 flex items-center justify-between">
                        <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                          {walletInfo?.label || "Unknown"}
                        </span>
                        <span className="font-mono text-sm text-muted-foreground">
                          {shortAddress(walletData.address)}
                        </span>
                      </div>
                      <p className="mb-4 text-xs text-muted-foreground">
                        {walletData.network} - {walletData.source}
                      </p>

                      {visibleTokens.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          {walletData.tokens.length === 0
                            ? "No tokens found."
                            : "Only hidden spam tokens found."}
                        </p>
                      ) : (
                        <ul className="space-y-3">
                          {visibleTokens.map((token) => (
                            <li
                              key={token.contractAddress}
                              className="flex items-center justify-between gap-4 text-sm"
                            >
                              <span className="min-w-0">
                                <span className="flex items-center gap-2 font-medium text-foreground/80">
                                  <span className="truncate">{token.symbol}</span>
                                  <RiskBadge
                                    level={token.riskLevel}
                                    reasons={token.riskReasons}
                                  />
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                  {shortAddress(token.contractAddress)}
                                </span>
                              </span>
                              <span className="shrink-0 font-mono">
                                {formatTokenAmount(token.formattedBalance)}
                              </span>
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
        </>
      )}
    </div>
  );
}
