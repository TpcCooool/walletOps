import { getChainLogs, getPublicClient } from "@/lib/contract-snapshot";
import { corsJson, corsPreflight } from "@/lib/api/cors";
import { createRequestId } from "@/lib/api/response";

export const dynamic = "force-dynamic";

const defaultBlockRange = BigInt(100);
const maxBlockRange = BigInt(1000);

function getRpcErrorMessage(error: unknown) {
  const message =
    error instanceof Error ? error.message : "Unable to load events";
  if (message.includes("413") || message.includes("Request Too Large")) {
    return "Log query is too broad for the RPC provider. Use a contract address and a smaller block range.";
  }
  return message;
}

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
    const url = new URL(request.url);
    const address = url.searchParams.get("address") ?? undefined;

    if (!address) {
      return corsJson(
        request,
        {
          requestId,
          code: "MISSING_ADDRESS",
          message:
            "Contract address is required for log queries. Broad all-contract log scans are too large for this RPC provider.",
          hint: "Pass ?address=0x... and optionally fromBlock/toBlock.",
        },
        { status: 400 },
      );
    }

    const { client } = getPublicClient(chainId);
    const latestBlock = await client.getBlockNumber();
    const requestedFromBlock = url.searchParams.get("fromBlock");
    const requestedToBlock = url.searchParams.get("toBlock");
    const toBlock = requestedToBlock ? BigInt(requestedToBlock) : latestBlock;
    const fromBlock = requestedFromBlock
      ? BigInt(requestedFromBlock)
      : toBlock > defaultBlockRange
        ? toBlock - defaultBlockRange
        : BigInt(0);

    if (toBlock < fromBlock) {
      return corsJson(
        request,
        {
          requestId,
          code: "INVALID_BLOCK_RANGE",
          message: "toBlock must be greater than or equal to fromBlock.",
        },
        { status: 400 },
      );
    }

    if (toBlock - fromBlock > maxBlockRange) {
      return corsJson(
        request,
        {
          requestId,
          code: "BLOCK_RANGE_TOO_WIDE",
          message: "Block range is limited to 1000 blocks per request.",
          hint: "Split the query into smaller block windows.",
        },
        { status: 400 },
      );
    }

    const logs = await getChainLogs({ address, fromBlock, toBlock, chainId });

    return corsJson(request, {
      requestId,
      chainId: Number(chainId),
      fromBlock: fromBlock.toString(),
      toBlock: toBlock.toString(),
      count: logs.length,
      logs,
    });
  } catch (error) {
    return corsJson(
      request,
      {
        requestId,
        code: "EVENTS_QUERY_FAILED",
        message: getRpcErrorMessage(error),
        hint: "Narrow the block range or use a more capable indexed provider.",
      },
      { status: 400 },
    );
  }
}
