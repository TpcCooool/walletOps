import { PageHeader } from "@/components/ui/page-header";
import { NetworkAnalytics } from "@/features/sepolia/network-analytics";

export default function AnalyticsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analytics"
        title="Network Metrics"
        description="Display live RPC metrics for the connected chain. Contract usage analytics can be layered on top once an indexer is configured."
      />
      <NetworkAnalytics />
    </div>
  );
}
