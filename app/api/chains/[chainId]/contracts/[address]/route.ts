import { getContractStateSnapshot } from "@/lib/contract-snapshot";
import { corsJson, corsPreflight } from "@/lib/api/cors";

export const dynamic = "force-dynamic";

type ContractRouteContext = {
  params: Promise<{
    chainId: string;
    address: string;
  }>;
};

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function GET(request: Request, context: ContractRouteContext) {
  try {
    const { chainId, address } = await context.params;

    return corsJson(request, await getContractStateSnapshot(address, chainId));
  } catch (error) {
    return corsJson(
      request,
      {
        error:
          error instanceof Error ? error.message : "Unable to load contract",
      },
      { status: 400 },
    );
  }
}
