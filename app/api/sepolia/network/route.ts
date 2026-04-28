import { getSepoliaNetworkSnapshot } from "@/lib/sepolia";
import { corsJson, corsPreflight } from "@/lib/api/cors";

export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function GET(request: Request) {
  return corsJson(request, await getSepoliaNetworkSnapshot());
}
