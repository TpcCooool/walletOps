import { notFound } from "next/navigation";
import { DataCard } from "@/components/ui/data-card";
import { PageHeader } from "@/components/ui/page-header";
import { getSepoliaContractSnapshot } from "@/lib/sepolia";

type ContractDetailPageProps = {
  params: Promise<{
    address: string;
  }>;
};

export default async function ContractDetailPage({
  params,
}: ContractDetailPageProps) {
  
  const { address } = await params;
  const contract = await getSepoliaContractSnapshot(address).catch(() => null);

  if (!contract) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Contract Detail"
        title={contract.address}
        description={`Live ${contract.network} contract state read directly from RPC for contract operations inspection.`}
      />

      <section className="grid gap-4 lg:grid-cols-3">
        <DataCard label="Network" value={contract.network} />
        <DataCard
          label="Bytecode"
          value={contract.hasBytecode ? "Found" : "Not found"}
          helper={`${contract.bytecodeSize} bytes`}
        />
        <DataCard
          label="Balance"
          value={`${Number(contract.balanceEth).toFixed(6)} ETH`}
          helper="Native Sepolia ETH"
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <DataCard
          label="Address"
          value={contract.address}
          helper="Checksummed address"
        />
        <DataCard
          label="Nonce"
          value={contract.transactionCount.toString()}
          helper="RPC transaction count"
        />
      </section>

      <a
        href={contract.explorerUrl}
        target="_blank"
        rel="noreferrer"
        className="inline-flex rounded-md border border-black/10 px-4 py-2 text-sm font-medium transition hover:bg-black/[0.04] dark:border-white/10 dark:hover:bg-white/[0.06]"
      >
        Open on Sepolia Etherscan
      </a>
    </div>
  );
}
