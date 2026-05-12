import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import {
  assertAlchemySupportedChainId,
  getAlchemyChainConfig,
  getAlchemyTokenBalances,
} from "@/lib/alchemy-token-api";
import { apiError, createRequestId } from "@/lib/api/response";

type RouteContext = {
  params: Promise<{ address: string }>;
};

function normalizeTokenError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);

  if (/ALCHEMY_.*required/i.test(message)) {
    return {
      status: 503,
      code: "ALCHEMY_RPC_NOT_CONFIGURED",
      message: "Alchemy RPC is required to list all ERC20 token balances.",
      hint: message,
    };
  }

  if (/unsupported alchemy token chain/i.test(message)) {
    return {
      status: 400,
      code: "UNSUPPORTED_CHAIN",
      message: "Token balance scanning is not enabled for this chain.",
      hint: "Use Ethereum, Sepolia, Base, or Arbitrum for the MVP demo.",
    };
  }

  return {
    status: 502,
    code: "TOKEN_BALANCE_FETCH_FAILED",
    message: "Failed to fetch token balances from Alchemy.",
    hint: "Check the configured Alchemy RPC URL and provider quota.",
  };
}

export async function GET(request: Request, { params }: RouteContext) {
  const requestId = createRequestId();
  const { address: addressInput } = await params;

  if (!isAddress(addressInput)) {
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
    const url = new URL(request.url);
    const chainId = assertAlchemySupportedChainId(url.searchParams.get("chainId"));
    const address = getAddress(addressInput);
    const chainConfig = getAlchemyChainConfig(chainId);
    const tokens = await getAlchemyTokenBalances({
      address,
      chainId,
    });

    return NextResponse.json({
      requestId,
      address,
      chainId,
      network: chainConfig.chain.name,
      source: "alchemy_getTokenBalances+alchemy_getTokenMetadata",
      tokens,
    });
  } catch (error) {
    const normalizedError = normalizeTokenError(error);

    console.error("[wallet.tokens] failed", {
      requestId,
      address: addressInput,
      code: normalizedError.code,
      message: error instanceof Error ? error.message : String(error),
    });

    return apiError(
      {
        code: normalizedError.code,
        message: normalizedError.message,
        hint: normalizedError.hint,
        requestId,
      },
      normalizedError.status,
    );
  }
}
