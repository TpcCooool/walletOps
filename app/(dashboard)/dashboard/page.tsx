import { PageHeader } from "@/components/ui/page-header";
import { WalletOverview } from "@/components/wallet/wallet-overview";

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title="WalletOps Console"
        description="ERC20 Approval Risk Monitor — scan watched wallets for risky allowances, then revoke on-chain. Built on wagmi · viem · RainbowKit."
      />

      <WalletOverview />
    </div>
  );
}
