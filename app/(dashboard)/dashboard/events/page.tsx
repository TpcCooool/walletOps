import { PageHeader } from "@/components/ui/page-header";
import { EventLogSearch } from "@/features/sepolia/event-log-search";

export default function EventsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Events"
        title="Sepolia Event Logs"
        description="Query real Sepolia logs by contract address and block range. Broad all-contract scans are blocked to protect the RPC provider."
      />
      <EventLogSearch />
    </div>
  );
}
