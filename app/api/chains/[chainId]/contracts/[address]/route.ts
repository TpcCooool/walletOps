import { getContractStateSnapshot } from "@/lib/contract-snapshot";
import { corsJson, corsPreflight } from "@/lib/api/cors";
import { createRequestId } from "@/lib/api/response";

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
  const requestId = createRequestId();
  try {
    const { chainId, address } = await context.params;

    return corsJson(request, {
      requestId,
      ...(await getContractStateSnapshot(address, chainId)),
    });
  } catch (error) {
    return corsJson(
      request,
      {
        requestId,
        code: "CONTRACT_LOOKUP_FAILED",
        message:
          error instanceof Error ? error.message : "Unable to load contract",
        hint: "Ensure chainId is supported and address is a valid EVM contract address.",
      },
      { status: 400 },
    );
  }
}
