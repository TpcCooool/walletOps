/**
 * settings page — 项目设置页面
 * settings page — project settings page
 *
 * 展示和管理项目级别的配置信息，包括支持的链列表、RPC 密钥配置状态和安全提示。
 * Displays and manages project-level configuration, including supported chain list, RPC key configuration status and security tips.
 * 主要内容：
 * Main content:
 *  1. 主网链和测试网链列表展示（含浏览器和水龙头链接）
 *     Mainnet and testnet chain list display (with explorer and faucet links)
 *  2. RPC 密钥风险警示和服务端/浏览器端密钥使用说明
 *     RPC key risk warnings and server-side/browser-side key usage instructions
 *  3. 各类环境变量配置状态可视化（Alchemy、各链公共 RPC）
 *     Visualization of various env var configuration status (Alchemy, public RPCs per chain)
 *  4. CORS 白名单和 Etherscan 调用间隔展示
 *     CORS allowlist and Etherscan call interval display
 *
 * 此页面为只读展示，实际配置通过修改 .env.local 或部署环境变量生效。
 * This page is read-only display; actual configuration takes effect by modifying .env.local or deployment env vars.
 */

import { PageHeader } from "@/components/ui/page-header";
import { mainnetChains, testnetChains, type SupportedChain } from "@/lib/chains";

/**
 * SettingsPage — 设置页面主组件
 * SettingsPage — settings page main component
 *
 * 从服务端环境变量读取当前项目的各项配置状态，
 * 渲染链列表分组和 RPC 配置安全提示区域。
 * Reads various configuration statuses of the current project from server-side env vars,
 * rendering grouped chain lists and RPC configuration security warning sections.
 */
export default function SettingsPage() {
  const corsAllowedOrigins =
    process.env.CORS_ALLOWED_ORIGINS?.trim() || "(not set, same-origin only)";
  const etherscanMinIntervalMs =
    process.env.ETHERSCAN_MIN_INTERVAL_MS?.trim() || "550 (default)";
  const hasPrivateAlchemyApiKey = Boolean(process.env.ALCHEMY_API_KEY?.trim());
  const hasPublicMainnetRpc = Boolean(
    process.env.NEXT_PUBLIC_MAINNET_RPC_URL?.trim(),
  );
  const hasPublicSepoliaRpc = Boolean(
    process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL?.trim(),
  );
  const hasPublicBaseRpc = Boolean(process.env.NEXT_PUBLIC_BASE_RPC_URL?.trim());
  const hasPublicArbitrumRpc = Boolean(
    process.env.NEXT_PUBLIC_ARBITRUM_RPC_URL?.trim(),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Settings"
        title="Project Settings"
        description="Centralize chain support, RPC providers, wallet settings, and dashboard preferences."
      />

      <ChainSection title="Mainnet chains" chains={mainnetChains} />
      <ChainSection title="Testnet chains" chains={testnetChains} />

      <section className="rounded-lg border border-amber-300/60 bg-amber-50/60 p-5 shadow-sm dark:border-amber-400/30 dark:bg-amber-950/20">
        <h2 className="text-base font-semibold">RPC Key Risk & Provider Guardrails</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-foreground/80">
          <li>
            `NEXT_PUBLIC_*` values are exposed to the browser — if a URL embeds a
            provider key, any visitor can extract and abuse it.
          </li>
          <li>
            Token / approval scans use the server-side private `ALCHEMY_API_KEY`;
            browser-side RPC is only used for wallet connection and basic chain
            state.
          </li>
          <li>
            If you must use a public RPC key in production, configure domain
            allowlists, QPS rate limits, and alerts on the Alchemy side.
          </li>
          <li>
            Minimum Etherscan call interval (`ETHERSCAN_MIN_INTERVAL_MS`):{" "}
            {etherscanMinIntervalMs} ms.
          </li>
          <li>
            API CORS allowlist (`CORS_ALLOWED_ORIGINS`): {corsAllowedOrigins}.
          </li>
        </ul>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <StatusItem
            label="Private Alchemy API Key"
            active={hasPrivateAlchemyApiKey}
            activeText="Configured"
            inactiveText="Not configured"
            activeTone="safe"
          />
          <StatusItem
            label="Public Mainnet RPC"
            active={hasPublicMainnetRpc}
            activeText="Browser RPC configured"
            inactiveText="Using default public RPC"
          />
          <StatusItem
            label="Public Sepolia RPC"
            active={hasPublicSepoliaRpc}
            activeText="Configured"
            inactiveText="Not configured"
          />
          <StatusItem
            label="Public Base RPC"
            active={hasPublicBaseRpc}
            activeText="Configured"
            inactiveText="Not configured"
          />
          <StatusItem
            label="Public Arbitrum RPC"
            active={hasPublicArbitrumRpc}
            activeText="Configured"
            inactiveText="Not configured"
          />
        </div>
      </section>
    </div>
  );
}

/**
 * ChainSection — 链列表展示区块组件
 * ChainSection — chain list display section component
 *
 * 将一组链配置以卡片网格形式展示，每张卡片包含链名称、
 * Chain ID、类型标签以及区块链浏览器和测试网水龙头的快捷链接。
 * Displays a set of chain configs in a card grid. Each card includes chain name,
 * Chain ID, type label and quick links to block explorer and testnet faucet.
 *
 * @param title - 区块标题（如 "Mainnet chains" 或 "Testnet chains"）
 * @param title - section title (e.g. "Mainnet chains" or "Testnet chains")
 * @param chains - 要展示的链配置数组
 * @param chains - chain config array to display
 */
function ChainSection({
  title,
  chains,
}: {
  title: string;
  chains: readonly SupportedChain[];
}) {
  return (
    <section className="rounded-lg border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {chains.map((chain) => (
          <div
            key={chain.id}
            className="rounded-md border border-black/10 px-4 py-3 dark:border-white/10"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">{chain.name}</p>
                <p className="mt-1 text-sm text-foreground/60">
                  Chain ID {chain.id}
                </p>
              </div>
              <span className="rounded px-2 py-1 text-xs font-medium uppercase text-foreground/55 ring-1 ring-black/10 dark:ring-white/10">
                {chain.type}
              </span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href={chain.explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-md bg-[#1d4ed8] px-3 py-2 text-sm font-medium text-white transition hover:bg-[#1e40af]"
              >
                Explorer
              </a>
              {chain.faucetUrl ? (
                <a
                  href={chain.faucetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-md border border-black/10 px-3 py-2 text-sm font-medium transition hover:bg-black/[0.04] dark:border-white/10 dark:hover:bg-white/[0.06]"
                >
                  Faucet
                </a>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * StatusItem — 配置状态展示条目组件
 * StatusItem — config status display item component
 *
 * 用于以统一的标签 + 状态徽章形式展示某项配置是否已设置。
 * Used to display whether a config item is set in a unified label + status badge form.
 * active 状态的徽章颜色由 activeTone 参数决定：
 * active state badge color is determined by activeTone param:
 *  - "safe": 绿色（表示安全且推荐的配置，如私有密钥）
 *    "safe": green (indicates safe and recommended config, e.g. private keys)
 *  - "warning": 琥珀色（表示需注意的配置，如暴露在浏览器中的 RPC）
 *    "warning": amber (indicates config requiring attention, e.g. browser-exposed RPC)
 *
 * @param label - 配置项名称（标签）
 * @param label - config item name (label)
 * @param active - 是否已配置（true/false）
 * @param active - whether configured (true/false)
 * @param activeText - 已配置时显示的文本
 * @param activeText - text to show when configured
 * @param inactiveText - 未配置时显示的文本
 * @param inactiveText - text to show when not configured
 * @param activeTone - 激活状态颜色基调
 * @param activeTone - active state color tone
 */
function StatusItem({
  label,
  active,
  activeText,
  inactiveText,
  activeTone = "warning",
}: {
  label: string;
  active: boolean;
  activeText: string;
  inactiveText: string;
  activeTone?: "warning" | "safe";
}) {
  const activeClass =
    activeTone === "safe"
      ? "rounded bg-emerald-100 px-2 py-1 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
      : "rounded bg-amber-100 px-2 py-1 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200";

  return (
    <div className="rounded-md border border-black/10 px-4 py-3 dark:border-white/10">
      <p className="text-xs font-semibold uppercase text-foreground/55">{label}</p>
      <p className="mt-1 text-sm">
        <span
          className={
            active
              ? activeClass
              : "rounded bg-emerald-100 px-2 py-1 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
          }
        >
          {active ? activeText : inactiveText}
        </span>
      </p>
    </div>
  );
}
