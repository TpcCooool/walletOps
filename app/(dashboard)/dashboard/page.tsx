import { PageHeader } from "@/components/ui/page-header";
import { WalletOverview } from "@/components/wallet/wallet-overview";

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title="WalletOps Console"
        description="A comprehensive dashboard to monitor multi-wallet assets, tokens, and transactions."
      />

      <WalletOverview />
    </div>
  );
}
