import { PageHeader } from "@/components/ui/page-header";
import { AggregatedTransactions } from "@/components/wallet/aggregated-transactions";

export default function TransactionsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Activity"
        title="Transaction History"
        description="Review recent on-chain activity across watched wallets, similar to a DeBank history feed."
      />
      <AggregatedTransactions />
    </div>
  );
}
