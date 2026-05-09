import { PageHeader } from "@/components/ui/page-header";
import { AggregatedTransactions } from "@/components/wallet/aggregated-transactions";
import { TxSignaturePreview } from "@/components/wallet/tx-signature-preview";

export default function TransactionsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Activity"
        title="Recent Transactions"
        description="View the most recent transactions from all wallets in your watchlist."
      />
      <TxSignaturePreview />
      <AggregatedTransactions />
    </div>
  );
}
