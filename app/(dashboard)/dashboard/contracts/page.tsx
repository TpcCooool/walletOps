import { PageHeader } from "@/components/ui/page-header";
import { ContractLookup } from "@/features/sepolia/contract-lookup";

export default function ContractsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Contracts"
        title="Sepolia Contract Lookup"
        description="Enter a Sepolia address and verify bytecode, ETH balance, nonce, and explorer status from live RPC data."
      />

      <ContractLookup />
    </div>
  );
}
