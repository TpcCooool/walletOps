import { PageHeader } from "@/components/ui/page-header";
import { ContractLookup } from "@/features/contract-ops/contract-lookup";

export default function ContractsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Contract Ops"
        title="Contract Lookup"
        description="Inspect contract addresses with live onchain reads for the selected wallet network. Validate bytecode, nonce, balance, and explorer metadata."
      />

      <ContractLookup />
    </div>
  );
}
