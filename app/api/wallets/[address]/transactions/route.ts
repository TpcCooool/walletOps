/**
 * transactions route — 钱包交易历史查询 API
 * transactions route — wallet transaction history query API endpoint
 *
 * 这个路由用于查询指定钱包地址的交易历史记录，优先使用 Alchemy API，失败时回退到 Etherscan API。
 * This route queries transaction history records for a given wallet address, using Alchemy API first
 * and falling back to Etherscan API on failure.
 * 主要用于：
 * Primarily used for:
 *  1. 展示钱包最近的交易记录列表（资产转入/转出）
 *     Displaying the wallet's recent transaction list (asset transfers in/out)
 *  2. 支持 Alchemy getAssetTransfers 作为首选数据源
 *     Supporting Alchemy getAssetTransfers as the primary data source
 *  3. 当 Alchemy 不可用时自动回退到 Etherscan account txlist API
 *     Automatically falling back to Etherscan account txlist API when Alchemy is unavailable
 *  4. 支持多链环境下的交易查询
 *     Supporting transaction queries across multi-chain environments
 *
 * 该路由设置为 force-dynamic 以避免缓存，保证交易数据实时性。
 * This route is set to force-dynamic to avoid caching and ensure real-time transaction data.
 */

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

/**
 * 安全链 ID 解析 — 从请求参数或环境变量获取有效的链 ID
 * Safe chain ID parser — obtain a valid chain ID from request params or env vars
 *
 * 优先级：请求查询参数 chainId > 环境变量 ETHERSCAN_CHAIN_ID > 默认值 1（以太坊主网）。
 * Priority: request query param chainId > env var ETHERSCAN_CHAIN_ID > default 1 (Ethereum mainnet).
 *
 * @param request - HTTP 请求对象，用于提取 URL 查询参数
 * @param request - HTTP request object for extracting URL query parameters
 * @returns 经过数值验证的正整数链 ID，默认为 1
 * @returns Validated positive integer chain ID, defaults to 1
 */
function getSafeChainId(request: Request) {
  const url = new URL(request.url);
  const configuredChainId =
    url.searchParams.get("chainId")?.trim() ||
    process.env.ETHERSCAN_CHAIN_ID?.trim() ||
    "1";
  const chainId = Number(configuredChainId);

  return Number.isFinite(chainId) && chainId > 0 ? Math.floor(chainId) : 1;
}

/**
 * Etherscan 业务逻辑错误提取 — 从 Etherscan API 响应中解析逻辑层面的错误信息
 * Etherscan logical error extractor — parse logic-level error messages from Etherscan API responses
 *
 * Etherscan API 在 HTTP 200 下可能通过 status="0" 字段表示业务错误，
 * 本函数负责识别并提取 result 或 message 字段中的错误描述。
 * Etherscan API may indicate business errors via status="0" field even under HTTP 200;
 * this function identifies and extracts error descriptions from result or message fields.
 *
 * @param payload - Etherscan API 返回的原始 JSON 响应体
 * @param payload - Raw JSON response body from Etherscan API
 * @returns 业务错误消息字符串，无错误时返回空字符串
 * @returns Business error message string, empty string if no error
 */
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

/**
 * 空交易记录判定 — 检测 Etherscan 响应是否为 "无交易" 的合法场景
 * Empty transaction detector — detect if Etherscan response is a valid "no transactions" scenario
 *
 * Etherscan 在地址无交易时会在 message 字段中返回 "No transactions found"，
 * 这属于正常业务状态而非错误，需要特殊处理返回空数组。
 * Etherscan returns "No transactions found" in message field when address has no transactions;
 * this is a normal business state (not an error) and should return an empty array.
 *
 * @param payload - Etherscan API 返回的原始 JSON 响应体
 * @param payload - Raw JSON response body from Etherscan API
 * @returns 是否为无交易记录的正常响应
 * @returns Whether it is a normal empty transaction response
 */
function isNoTransactionsPayload(payload: unknown) {
  const message =
    payload && typeof payload === "object"
      ? String((payload as { message?: unknown }).message ?? "")
      : "";

  return message.toLowerCase().includes("no transactions found");
}

/**
 * GET 请求处理 — 查询指定钱包的交易历史记录
 * GET request handler — query transaction history records for a wallet address
 *
 * 采用双数据源回退策略：先尝试 Alchemy getAssetTransfers，
 * 失败时自动降级到 Etherscan account txlist API（需配置 ETHERSCAN_API_KEY）。
 * Uses a dual-data-source fallback strategy: first attempts Alchemy getAssetTransfers,
 * automatically degrades to Etherscan account txlist API on failure (requires ETHERSCAN_API_KEY).
 *
 * 查询参数：
 * Query parameters:
 *  - chainId: 目标链 ID（可选，默认为 1 或 ETHERSCAN_CHAIN_ID）
 *  - chainId: Target chain ID (optional, defaults to 1 or ETHERSCAN_CHAIN_ID)
 *
 * Etherscan 回退模式限制：
 * Etherscan fallback mode limitation:
 *  - 仅获取最近 10 条交易记录（offset=10），避免 API 配额过度消耗
 *  - Only fetches the latest 10 transactions (offset=10) to avoid excessive API quota usage
 *
 * @param request - 包含可选 chainId 查询参数的 HTTP 请求
 * @param request - HTTP request with optional chainId query parameter
 * @param params - 包含钱包地址参数的路由上下文
 * @param params - Route context with wallet address parameter
 * @returns 交易记录列表 JSON 或标准化错误响应
 * @returns Transaction record list JSON or standardized error response
 */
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
        offset: 10,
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
