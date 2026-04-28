import { PageHeader } from "@/components/ui/page-header";
import { SepoliaOverview } from "@/features/sepolia/sepolia-overview";

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sepolia"
        title="Live Testnet Dashboard"
        description="Read connected wallet state, Sepolia balance, latest block, gas price, and RPC status from real chain data."
      />

      <SepoliaOverview />
    </div>
  );
}
