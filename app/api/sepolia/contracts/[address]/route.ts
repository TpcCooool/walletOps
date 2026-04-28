import { getSepoliaContractSnapshot } from "@/lib/sepolia";

export const dynamic = "force-dynamic";

type ContractRouteContext = {
  params: Promise<{
    address: string;
  }>;
};

export async function GET(_request: Request, context: ContractRouteContext) {
  try {
    const { address } = await context.params;

    return Response.json(await getSepoliaContractSnapshot(address));
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "Unable to load contract",
      },
      { status: 400 },
    );
  }
}
