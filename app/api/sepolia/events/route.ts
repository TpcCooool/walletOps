import { getSepoliaLogs, sepoliaClient } from "@/lib/sepolia";
import { corsJson, corsPreflight } from "@/lib/api/cors";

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

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const address = url.searchParams.get("address") ?? undefined;

    if (!address) {
      return corsJson(
        request,
        {
          error:
            "Contract address is required for Sepolia log queries. Broad all-contract log scans are too large for this RPC provider.",
        },
        { status: 400 },
      );
    }

    const latestBlock = await sepoliaClient.getBlockNumber();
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
        { error: "toBlock must be greater than or equal to fromBlock" },
        { status: 400 },
      );
    }

    if (toBlock - fromBlock > maxBlockRange) {
      return corsJson(
        request,
        { error: "Block range is limited to 1000 blocks per request" },
        { status: 400 },
      );
    }

    const logs = await getSepoliaLogs({ address, fromBlock, toBlock });

    return corsJson(request, {
      chainId: 11155111,
      fromBlock: fromBlock.toString(),
      toBlock: toBlock.toString(),
      count: logs.length,
      logs,
    });
  } catch (error) {
    return corsJson(
      request,
      {
        error: getRpcErrorMessage(error),
      },
      { status: 400 },
    );
  }
}
