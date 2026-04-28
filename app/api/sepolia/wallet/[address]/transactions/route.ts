import { corsJson, corsPreflight } from "@/lib/api/cors";
import { getSepoliaWalletTransactions } from "@/lib/sepolia";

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
  try {
    const { address } = await context.params;

    return corsJson(request, await getSepoliaWalletTransactions(address));
  } catch (error) {
    return corsJson(
      request,
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to load wallet transactions",
      },
      { status: 400 },
    );
  }
}
