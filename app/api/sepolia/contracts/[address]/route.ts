import { getSepoliaContractSnapshot } from "@/lib/sepolia";
import { corsJson, corsPreflight } from "@/lib/api/cors";

export const dynamic = "force-dynamic";

type ContractRouteContext = {
  params: Promise<{
    address: string;
  }>;
};

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function GET(request: Request, context: ContractRouteContext) {
  try {
    const { address } = await context.params;

    return corsJson(request, await getSepoliaContractSnapshot(address));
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
