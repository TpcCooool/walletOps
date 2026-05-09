import { PageHeader } from "@/components/ui/page-header";
import { ContractLookup } from "@/features/sepolia/contract-lookup";

export default function ContractsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Contract Ops"
        title="Contract Lookup"
        description="Inspect contract addresses with live onchain reads. Validate bytecode, nonce, balance, and explorer metadata for testnet contract operations demos."
      />

      <ContractLookup />
    </div>
  );
}
