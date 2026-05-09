import { PageHeader } from "@/components/ui/page-header";
import { EventLogSearch } from "@/features/sepolia/event-log-search";

export default function EventsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Events"
        title="Event Logs"
        description="Query logs by contract address and block range for the connected chain. Broad all-contract scans are blocked to protect the RPC provider."
      />
      <EventLogSearch />
    </div>
  );
}
