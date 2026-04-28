import { PageHeader } from "@/components/ui/page-header";
import { WalletTransactions } from "@/features/sepolia/wallet-transactions";

export default function TransactionsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Transactions"
        title="Sepolia Wallet Activity"
        description="Show real wallet nonce, balance, and Sepolia explorer links without fabricating transaction history."
      />
      <WalletTransactions />
    </div>
  );
}
