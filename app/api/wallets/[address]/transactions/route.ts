import { NextResponse } from "next/server";
import { isAddress } from "viem";
import { etherscanApi } from "@/lib/api/server";
import { apiError, createRequestId } from "@/lib/api/response";

const configuredChainId = Number(process.env.ETHERSCAN_CHAIN_ID?.trim() || "1");
const safeChainId =
  Number.isFinite(configuredChainId) && configuredChainId > 0
    ? Math.floor(configuredChainId)
    : 1;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ address: string }> }
) {
  const requestId = createRequestId();
  const resolvedParams = await params;
  const address = resolvedParams.address;

  if (!isAddress(address)) {
    return apiError(
      {
        code: "INVALID_ADDRESS",
        message: "Invalid address format.",
        hint: "Use a checksummed EVM wallet address.",
        requestId,
      },
      400,
    );
  }

  try {
    const response = await etherscanApi.get("", {
      params: {
        module: "account",
        action: "txlist",
        address: address,
        startblock: 0,
        endblock: 99999999,
        page: 1,
        offset: 10, // Only fetch the 10 most recent transactions
        sort: "desc",
      },
    });

    if (response.data.status === "0" && response.data.message === "No transactions found") {
      return NextResponse.json({
        requestId,
        chainId: safeChainId,
        address,
        transactions: [],
      });
    }

    if (response.data.status !== "1") {
      throw new Error(response.data.result || "Failed to fetch transactions");
    }

    return NextResponse.json({
      requestId,
      chainId: safeChainId,
      address,
      transactions: response.data.result,
    });
  } catch (error) {
    console.error("[wallet.transactions] failed", { requestId, address, error });
    return apiError(
      {
        code: "TXS_FETCH_FAILED",
        message: "Failed to fetch transactions.",
        hint: "Verify ETHERSCAN_API_KEY and increase ETHERSCAN_MIN_INTERVAL_MS if needed.",
        requestId,
      },
      500,
    );
  }
}
