import { getSepoliaNetworkSnapshot } from "@/lib/sepolia";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await getSepoliaNetworkSnapshot());
}
