import { getWalletTransactions } from "@/lib/contract-snapshot";
import { corsJson, corsPreflight } from "@/lib/api/cors";
import { createRequestId } from "@/lib/api/response";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ chainId: string; address: string }>;
};

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function GET(request: Request, context: RouteContext) {
  const requestId = createRequestId();
  try {
    const { chainId, address } = await context.params;
    const data = await getWalletTransactions(address, chainId);
    return corsJson(request, { requestId, ...data });
  } catch (error) {
    return corsJson(
      request,
      {
        requestId,
        code: "WALLET_TXS_FETCH_FAILED",
        message:
          error instanceof Error
            ? error.message
            : "Unable to load wallet transactions",
        hint: "Ensure chainId and address are valid, and ETHERSCAN_API_KEY is set.",
      },
      { status: 400 },
    );
  }
}
