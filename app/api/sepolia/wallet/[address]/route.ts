import { getSepoliaWalletSnapshot } from "@/lib/sepolia";
import { corsJson, corsPreflight } from "@/lib/api/cors";
import { createRequestId } from "@/lib/api/response";

export const dynamic = "force-dynamic";

type WalletRouteContext = {
  params: Promise<{
    address: string;
  }>;
};

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function GET(request: Request, context: WalletRouteContext) {
  const requestId = createRequestId();
  try {
    const { address } = await context.params;

    return corsJson(request, {
      requestId,
      ...(await getSepoliaWalletSnapshot(address)),
    });
  } catch (error) {
    return corsJson(
      request,
      {
        requestId,
        code: "SEPOLIA_WALLET_SNAPSHOT_FAILED",
        message: error instanceof Error ? error.message : "Unable to load wallet",
        hint: "Ensure wallet address is valid and SEPOLIA_RPC_URL is reachable.",
      },
      { status: 400 },
    );
  }
}
