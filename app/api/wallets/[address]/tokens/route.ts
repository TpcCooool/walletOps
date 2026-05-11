import { NextResponse } from "next/server";
import { isAddress } from "viem";
import { etherscanApi } from "@/lib/api/server";
import { apiError, createRequestId } from "@/lib/api/response";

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
    // Note: Free Etherscan API doesn't have a direct "get all ERC20 balances" endpoint
    // It only allows getting balance for a *specific* token address.
    // For a real production app to get ALL tokens in one go, you'd use Alchemy, Moralis, or Covalent.
    // For this MVP using Etherscan, we will simulate/fetch a few known major tokens on Mainnet as a demo,
    // or return a mock list if we want to show UI.
    
    // To keep it real but simple without Alchemy API keys yet:
    // Let's check balances of a few top tokens (USDT, USDC, LINK, DAI, WBTC, UNI, PEPE)
    const topTokens = [
      { symbol: "USDT", contractAddress: "0xdac17f958d2ee523a2206206994597c13d831ec7", decimals: 6 },
      { symbol: "USDC", contractAddress: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", decimals: 6 },
      { symbol: "LINK", contractAddress: "0x514910771af9ca656af840dff83e8264ecf986ca", decimals: 18 },
      { symbol: "DAI", contractAddress: "0x6b175474e89094c44da98b954eedeac495271d0f", decimals: 18 },
      { symbol: "WBTC", contractAddress: "0x2260fac5e5542a773aa44fbcfedf7c193bc2c599", decimals: 8 },
      { symbol: "UNI", contractAddress: "0x1f9840a85d5af5bf1d1762f925bdaddc4201f984", decimals: 18 },
      { symbol: "PEPE", contractAddress: "0x6982508145454ce325ddbe47a25d4ec3d2311933", decimals: 18 },
    ];

    const tokenPromises = topTokens.map(async (token) => {
      try {
        const response = await etherscanApi.get("", {
          params: {
            module: "account",
            action: "tokenbalance",
            contractaddress: token.contractAddress,
            address: address,
            tag: "latest",
          },
        });

        if (response.data.status === "1" && response.data.result !== "0") {
          return {
            ...token,
            rawBalance: response.data.result,
            formattedBalance: (Number(response.data.result) / Math.pow(10, token.decimals)).toString(),
          };
        }
        return null;
      } catch (err) {
        console.error(`Failed to fetch ${token.symbol} balance:`, err);
        return null;
      }
    });

    const results = await Promise.all(tokenPromises);
    const validTokens = results.filter(Boolean);

    return NextResponse.json({
      requestId,
      address,
      tokens: validTokens,
    });
  } catch (error) {
    console.error("[wallet.tokens] failed", { requestId, address, error });
    return apiError(
      {
        code: "TOKENS_FETCH_FAILED",
        message: "Failed to fetch token balances.",
        hint: "Check ETHERSCAN_API_KEY and provider rate limits.",
        requestId,
      },
      500,
    );
  }
}
