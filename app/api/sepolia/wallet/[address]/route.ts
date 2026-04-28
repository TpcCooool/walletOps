import { getSepoliaWalletSnapshot } from "@/lib/sepolia";

export const dynamic = "force-dynamic";

type WalletRouteContext = {
  params: Promise<{
    address: string;
  }>;
};

export async function GET(_request: Request, context: WalletRouteContext) {
  try {
    const { address } = await context.params;

    return Response.json(await getSepoliaWalletSnapshot(address));
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : "Unable to load wallet",
      },
      { status: 400 },
    );
  }
}
