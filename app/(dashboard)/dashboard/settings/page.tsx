import { PageHeader } from "@/components/ui/page-header";
import { mainnetChains, testnetChains, type SupportedChain } from "@/lib/chains";
import { sepoliaConfig } from "@/lib/sepolia";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Settings"
        title="Project Settings"
        description="Centralize chain support, RPC providers, wallet settings, and dashboard preferences."
      />

      <ChainSection title="Mainnet chains" chains={mainnetChains} />
      <ChainSection title="Testnet chains" chains={testnetChains} />
      <section className="rounded-lg border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
        <h2 className="text-base font-semibold">Active Sepolia RPC</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="rounded-md border border-black/10 px-4 py-3 dark:border-white/10">
            <p className="text-xs font-semibold uppercase text-foreground/50">
              RPC host
            </p>
            <p className="mt-2 break-all font-mono text-sm">
              {new URL(sepoliaConfig.rpcUrl).host}
            </p>
          </div>
          <div className="rounded-md border border-black/10 px-4 py-3 dark:border-white/10">
            <p className="text-xs font-semibold uppercase text-foreground/50">
              Environment override
            </p>
            <p className="mt-2 font-mono text-sm">SEPOLIA_RPC_URL</p>
          </div>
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
