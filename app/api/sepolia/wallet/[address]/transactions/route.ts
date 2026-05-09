import { corsJson, corsPreflight } from "@/lib/api/cors";
import { getSepoliaWalletTransactions } from "@/lib/sepolia";
import { createRequestId } from "@/lib/api/response";

export const dynamic = "force-dynamic";

type TransactionsRouteContext = {
  params: Promise<{
    address: string;
  }>;
};

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function GET(
  request: Request,
  context: TransactionsRouteContext,
) {
  const requestId = createRequestId();
  try {
    const { address } = await context.params;

    return corsJson(request, {
      requestId,
      ...(await getSepoliaWalletTransactions(address)),
    });
  } catch (error) {
    return corsJson(
      request,
      {
        requestId,
        code: "SEPOLIA_TXS_FETCH_FAILED",
        message:
          error instanceof Error
            ? error.message
            : "Unable to load wallet transactions",
        hint: "Ensure wallet address is valid and SEPOLIA_RPC_URL is reachable.",
      },
      { status: 400 },
    );
  }
}
