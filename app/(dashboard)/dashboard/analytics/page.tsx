import { PageHeader } from "@/components/ui/page-header";
import { NetworkAnalytics } from "@/features/sepolia/network-analytics";

export default function AnalyticsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analytics"
        title="Sepolia Network Metrics"
        description="Display live Sepolia RPC metrics. Contract usage analytics can be layered on top once an indexer is configured."
      />
      <NetworkAnalytics />
    </div>
  );
}
