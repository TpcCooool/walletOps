/**
 * tokens route — 钱包 Token 余额查询 API
 * tokens route — wallet token balance query API endpoint
 *
 * 这个路由用于查询指定钱包地址的 ERC20 Token 余额列表，并为每个 Token 附加风险评分。
 * This route queries the ERC20 token balance list for a given wallet address and attaches risk scores for each token.
 * 主要用于：
 * Primarily used for:
 *  1. 展示钱包持有的所有 ERC20 Token 及其余额信息
 *     Displaying all ERC20 tokens held by the wallet and their balance information
 *  2. 通过 Alchemy Token API 获取 Token 元数据（名称、符号、小数位、Logo 等）
 *     Fetching token metadata (name, symbol, decimals, logo, etc.) via Alchemy Token API
 *  3. 结合内置的风险评分模型对 Token 进行安全性评估
 *     Assessing token safety using the built-in risk scoring model
 *  4. 支持多链环境下的 Token 余额查询
 *     Supporting token balance queries across multi-chain environments
 *
 * 数据来源：Alchemy getTokenBalances + getTokenMetadata + 自定义 Token 风险评分
 * Data sources: Alchemy getTokenBalances + getTokenMetadata + custom token risk scoring
 */

import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import {
  assertAlchemySupportedChainId,
  getAlchemyChainConfig,
  getAlchemyTokenBalances,
} from "@/lib/alchemy-token-api";
import { apiError, createRequestId } from "@/lib/api/response";
import { scoreTokenRisk } from "@/lib/token-risk";

type RouteContext = {
  params: Promise<{ address: string }>;
};

/**
 * Token 查询错误规范化 — 将异常转换为统一的 API 错误响应格式
 * Token query error normalizer — convert exceptions into unified API error response format
 *
 * 根据错误消息内容识别常见错误类型（Alchemy 未配置、链不支持、通用失败）并映射状态码。
 * Identifies common error types (Alchemy not configured, unsupported chain, general failure) from error messages and maps status codes.
 *
 * @param error - 捕获的异常对象
 * @param error - Caught exception object
 * @returns 包含状态码、错误代码、消息和提示的标准化错误对象
 * @returns Standardized error object with status, code, message, and hint
 */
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

/**
 * GET 请求处理 — 查询指定钱包的 ERC20 Token 余额及风险信息
 * GET request handler — query ERC20 token balances and risk info for a wallet address
 *
 * 通过 Alchemy Token API 获取地址持有的非零余额 Token，
 * 并为每个 Token 计算风险评分后返回结构化结果。
 * Gets non-zero balance tokens held by the address via Alchemy Token API,
 * computes risk scores for each token, and returns structured results.
 *
 * 查询参数：
 * Query parameters:
 *  - chainId: 目标链 ID（必填，必须是 Alchemy 支持的链）
 *  - chainId: Target chain ID (required, must be Alchemy-supported chain)
 *
 * 返回内容：
 * Response content:
 *  - 标准化的钱包地址、链 ID、网络名称
 *  - Normalized wallet address, chain ID, network name
 *  - 每个 Token 的余额、元数据和风险评分
 *  - Per-token balance, metadata, and risk score
 *
 * @param request - 包含 chainId 查询参数的 HTTP 请求
 * @param request - HTTP request containing chainId query parameter
 * @param context - 包含钱包地址参数的路由上下文
 * @param context - Route context with wallet address parameter
 * @returns Token 余额列表 JSON 或标准化错误响应
 * @returns Token balance list JSON or standardized error response
 */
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
    const tokensWithRisk = tokens.map((token) => ({
      ...token,
      ...scoreTokenRisk(token, chainId),
    }));

    return NextResponse.json({
      requestId,
      address,
      chainId,
      network: chainConfig.chain.name,
      source: "alchemy_getTokenBalances+alchemy_getTokenMetadata+token_risk",
      tokens: tokensWithRisk,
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
