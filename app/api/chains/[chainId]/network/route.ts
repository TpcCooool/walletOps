import { getNetworkSnapshot } from "@/lib/contract-snapshot";
import { corsJson, corsPreflight } from "@/lib/api/cors";
import { createRequestId } from "@/lib/api/response";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ chainId: string }>;
};

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function GET(request: Request, context: RouteContext) {
  const requestId = createRequestId();
  try {
    const { chainId } = await context.params;
    const data = await getNetworkSnapshot(chainId);
    return corsJson(request, { requestId, ...data });
  } catch (error) {
    return corsJson(
      request,
      {
        requestId,
        code: "NETWORK_SNAPSHOT_FAILED",
        message:
          error instanceof Error ? error.message : "Unable to load network snapshot",
        hint: "Ensure chainId is supported and the RPC URL is reachable.",
      },
      { status: 400 },
    );
  }
}
