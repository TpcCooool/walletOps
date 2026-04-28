import { PageHeader } from "@/components/ui/page-header";
import { WalletTransactions } from "@/features/sepolia/wallet-transactions";

export default function TransactionsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Transactions"
        title="Sepolia Wallet Activity"
        description="Show wallet balance, nonce, and recent Sepolia transactions from Etherscan."
      />
      <WalletTransactions />
    </div>
  );
}
