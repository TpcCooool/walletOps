import { NextResponse } from "next/server";
import axios from "axios";
import { getAddress, isAddress } from "viem";
import {
  assertAlchemySupportedChainId,
  getAlchemyAssetTransfers,
} from "@/lib/alchemy-token-api";
import { etherscanApi } from "@/lib/api/server";
import { apiError, createRequestId } from "@/lib/api/response";

export const dynamic = "force-dynamic";

function getSafeChainId(request: Request) {
  const url = new URL(request.url);
  const configuredChainId =
    url.searchParams.get("chainId")?.trim() ||
    process.env.ETHERSCAN_CHAIN_ID?.trim() ||
    "1";
  const chainId = Number(configuredChainId);

  return Number.isFinite(chainId) && chainId > 0 ? Math.floor(chainId) : 1;
}

function getEtherscanLogicalError(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return "";
  }

  const data = payload as {
    message?: unknown;
    result?: unknown;
    status?: unknown;
  };

  if (data.status !== "0") {
    return "";
  }

  if (typeof data.result === "string" && data.result) {
    return data.result;
  }

  return typeof data.message === "string" ? data.message : "";
}

function isNoTransactionsPayload(payload: unknown) {
  const message =
    payload && typeof payload === "object"
      ? String((payload as { message?: unknown }).message ?? "")
      : "";

  return message.toLowerCase().includes("no transactions found");
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ address: string }> }
) {
  const requestId = createRequestId();
  const resolvedParams = await params;
  const address = resolvedParams.address;
  const chainId = getSafeChainId(request);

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
    const alchemyChainId = assertAlchemySupportedChainId(chainId);
    const transactions = await getAlchemyAssetTransfers({
      address: getAddress(address),
      chainId: alchemyChainId,
    });

    return NextResponse.json({
      requestId,
      chainId,
      address,
      source: "alchemy_getAssetTransfers",
      transactions,
    });
  } catch (alchemyError) {
    console.warn("[wallet.transactions] alchemy fallback", {
      requestId,
      address,
      chainId,
      error: alchemyError,
    });
  }

  if (!process.env.ETHERSCAN_API_KEY?.trim()) {
    return apiError(
      {
        code: "TRANSACTION_HISTORY_PROVIDER_MISSING",
        message:
          "Alchemy RPC is not available for this chain and ETHERSCAN_API_KEY is not configured.",
        requestId,
      },
      503,
    );
  }

  try {
    const response = await etherscanApi.get("", {
      params: {
        chainid: chainId,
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

    if (isNoTransactionsPayload(response.data)) {
      return NextResponse.json({
        requestId,
        chainId,
        address,
        transactions: [],
      });
    }

    const logicalError = getEtherscanLogicalError(response.data);
    if (logicalError) {
      const isRateLimit = logicalError.toLowerCase().includes("rate limit");
      return apiError(
        {
          code: isRateLimit ? "ETHERSCAN_RATE_LIMITED" : "ETHERSCAN_ERROR",
          message: logicalError,
          hint: "Check ETHERSCAN_API_KEY, ETHERSCAN_API_URL, and chainId.",
          requestId,
        },
        isRateLimit ? 429 : 502,
      );
    }

    return NextResponse.json({
      requestId,
      chainId,
      address,
      source: "etherscan_account_txlist",
      transactions: response.data.result,
    });
  } catch (error) {
    console.error("[wallet.transactions] failed", { requestId, address, error });
    const message = axios.isAxiosError(error)
      ? error.message
      : error instanceof Error
        ? error.message
        : "Failed to fetch transactions.";

    return apiError(
      {
        code: "TXS_FETCH_FAILED",
        message,
        hint: "Verify ETHERSCAN_API_KEY and increase ETHERSCAN_MIN_INTERVAL_MS if needed.",
        requestId,
      },
      502,
    );
  }
}
