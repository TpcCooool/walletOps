import { PageHeader } from "@/components/ui/page-header";
import { mainnetChains, testnetChains, type SupportedChain } from "@/lib/chains";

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
