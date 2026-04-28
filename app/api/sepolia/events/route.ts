import { getSepoliaLogs, sepoliaClient } from "@/lib/sepolia";

export const dynamic = "force-dynamic";

const defaultBlockRange = BigInt(500);
const maxBlockRange = BigInt(5000);

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const address = url.searchParams.get("address") ?? undefined;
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
      return Response.json(
        { error: "toBlock must be greater than or equal to fromBlock" },
        { status: 400 },
      );
    }

    if (toBlock - fromBlock > maxBlockRange) {
      return Response.json(
        { error: "Block range is limited to 5000 blocks per request" },
        { status: 400 },
      );
    }

    const logs = await getSepoliaLogs({ address, fromBlock, toBlock });

    return Response.json({
      chainId: 11155111,
      fromBlock: fromBlock.toString(),
      toBlock: toBlock.toString(),
      count: logs.length,
      logs,
    });
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : "Unable to load events",
      },
      { status: 400 },
    );
  }
}
