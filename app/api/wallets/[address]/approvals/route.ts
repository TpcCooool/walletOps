/**
 * approvals route — 钱包授权额度检查 API
 * approvals route — wallet allowance/approval checking API endpoint
 *
 * 这个路由用于扫描指定钱包地址的 ERC20 Token 授权情况，评估潜在风险等级。
 * This route scans ERC20 token approvals for a given wallet address and assesses potential risk levels.
 * 主要用于：
 * Primarily used for:
 *  1. 检测钱包对已知 DeFi 协议（Uniswap、1inch、PancakeSwap 等）的授权额度
 *     Detecting wallet allowances to known DeFi protocols (Uniswap, 1inch, PancakeSwap, etc.)
 *  2. 评估授权风险（无限授权 / 高额授权 / 正常授权）
 *     Assessing approval risk (unlimited / high / normal allowances)
 *  3. 通过 multicall 批量查询避免 RPC 限流
 *     Using multicall batch queries to avoid RPC rate limits
 *  4. 支持多链环境下的授权检查
 *     Supporting approval checks across multi-chain environments
 *
 * 采用 Alchemy Token API + 已知 Spender 名单 + ERC20 allowance 方法组合实现。
 * Implemented using Alchemy Token API + known spender list + ERC20 allowance method.
 */

import { NextResponse } from "next/server";
import { erc20Abi, formatUnits, getAddress, isAddress, type Address } from "viem";
import {
  assertAlchemySupportedChainId,
  getAlchemyChainConfig,
  getAlchemyPublicClient,
  getAlchemyTokenBalances,
} from "@/lib/alchemy-token-api";
import { apiError, createRequestId } from "@/lib/api/response";

type RouteContext = {
  params: Promise<{ address: string }>;
};

type KnownSpender = {
  address: Address;
  label: string;
};

type ApprovalRow = {
  tokenAddress: Address;
  tokenSymbol: string;
  tokenDecimals: number;
  spender: Address;
  spenderLabel: string;
  allowanceRaw: string;
  allowanceFormatted: string;
  riskLevel: "unlimited" | "high" | "normal";
  riskReason: string;
  explorerUrl: string;
};

const maxApprovalTokens = Number(process.env.APPROVALS_MAX_TOKENS?.trim() || "25");
const unlimitedThreshold = BigInt(
  "0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
);

const sharedKnownSpenders = [
  {
    address: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
    label: "Uniswap Permit2",
  },
] as const;

const mainnetKnownSpenders = [
  {
    address: "0xE592427A0AEce92De3Edee1F18E0157C05861564",
    label: "Uniswap V3 SwapRouter",
  },
  {
    address: "0xEf1c6E67703c7BD7107eed8303Fbe6EC2554BF6B",
    label: "Uniswap Universal Router",
  },
  {
    address: "0x1111111254EEB25477B68fb85Ed929f73A960582",
    label: "1inch Aggregation Router v5",
  },
] as const;

const uniswapV3SwapRouter02 = {
  address: "0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45",
  label: "Uniswap V3 SwapRouter02",
} as const;

const oneInchAggregationRouterV5 = {
  address: "0x1111111254EEB25477B68fb85Ed929f73A960582",
  label: "1inch Aggregation Router v5",
} as const;

const arbitrumKnownSpenders = [
  uniswapV3SwapRouter02,
  oneInchAggregationRouterV5,
] as const;

const optimismKnownSpenders = [
  uniswapV3SwapRouter02,
  oneInchAggregationRouterV5,
] as const;

const baseKnownSpenders = [uniswapV3SwapRouter02] as const;

const polygonKnownSpenders = [
  uniswapV3SwapRouter02,
  oneInchAggregationRouterV5,
] as const;

const bscKnownSpenders = [
  {
    address: "0x10ED43C718714eb63d5aA57B78B54704E256024E",
    label: "PancakeSwap V2 Router",
  },
  {
    address: "0x13f4EA83D0bd40E75C8222255bc855a974568Dd4",
    label: "PancakeSwap V3 SmartRouter",
  },
  oneInchAggregationRouterV5,
] as const;

const chainKnownSpenders: Record<
  number,
  readonly { address: string; label: string }[]
> = {
  1: mainnetKnownSpenders,
  10: optimismKnownSpenders,
  56: bscKnownSpenders,
  137: polygonKnownSpenders,
  8453: baseKnownSpenders,
  42161: arbitrumKnownSpenders,
};

/**
 * 错误信息提取 — 从异常对象获取可读错误消息
 * Error message extractor — obtain readable error message from exception object
 *
 * 统一将任意类型的错误对象转换为字符串消息，便于日志记录和返回。
 * Uniformly converts any type of error object to a string message for logging and responses.
 *
 * @param error - 任意类型的异常对象
 * @param error - Exception object of any type
 * @returns 错误消息字符串
 * @returns Error message string
 */
function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * 已知 Spender 字符串解析 — 将 "地址:标签" 格式解析为结构化对象
 * Known spender string parser — parse "address:label" format into structured object
 *
 * 从环境变量配置字符串中解析自定义已知 Spender，验证地址有效性后返回。
 * Parses custom known spenders from environment variable config strings, validating address format.
 *
 * @param value - 格式为 "0xAddress:Label" 的字符串
 * @param value - String in "0xAddress:Label" format
 * @returns 解析成功返回 KnownSpender 对象，失败返回 null
 * @returns KnownSpender object on success, null on failure
 */
function parseKnownSpender(value: string): KnownSpender | null {
  const [addressInput, ...labelParts] = value.split(":");
  const label = labelParts.join(":").trim();

  if (!isAddress(addressInput)) {
    return null;
  }

  return {
    address: getAddress(addressInput),
    label: label || "Custom spender",
  };
}

/**
 * 自定义已知 Spender 获取 — 从环境变量读取并解析配置
 * Custom known spender fetcher — read and parse config from environment variables
 *
 * 读取 APPROVAL_KNOWN_SPENDERS 环境变量，支持逗号分隔的多个 Spender 配置。
 * Reads the APPROVAL_KNOWN_SPENDERS env var, supporting comma-separated multiple spender configs.
 *
 * @returns 已验证格式的自定义 Spender 数组
 * @returns Array of validated custom spender objects
 */
function getConfiguredKnownSpenders() {
  const rawValue = process.env.APPROVAL_KNOWN_SPENDERS?.trim();

  if (!rawValue) {
    return [];
  }

  return rawValue
    .split(",")
    .map((item) => parseKnownSpender(item.trim()))
    .filter((item): item is KnownSpender => item !== null);
}

/**
 * 已知 Spender 列表合并 — 整合内置和自定义 Spender 并去重
 * Known spender list merger — combine built-in and custom spenders with deduplication
 *
 * 根据指定链 ID 获取对应链的内置 Spender，合并通用 Spender 和自定义配置后去重。
 * Gets built-in chain-specific spenders by chain ID, merges with shared and custom configs, then deduplicates.
 *
 * @param chainId - 目标区块链链 ID
 * @param chainId - Target blockchain chain ID
 * @returns 去重后的完整已知 Spender 列表
 * @returns Deduplicated complete known spender list
 */
function getKnownSpenders(chainId: number) {
  const defaultSpenders: KnownSpender[] = [
    ...sharedKnownSpenders,
    ...(chainKnownSpenders[chainId] ?? []),
  ].map((spender) => ({
      address: getAddress(spender.address),
      label: spender.label,
    }));
  const defaults = defaultSpenders.concat(getConfiguredKnownSpenders());
  const deduped = new Map<string, KnownSpender>();

  for (const spender of defaults) {
    deduped.set(spender.address.toLowerCase(), spender);
  }

  return Array.from(deduped.values());
}

/**
 * 风险等级判定 — 根据授权额度数值计算风险等级
 * Risk level evaluator — calculate risk level from allowance value
 *
 * 风险评估规则：超过 uint256 最大值视为无限授权，格式化后数值 ≥100,000 视为高风险。
 * Risk rules: exceeding uint256 max = unlimited, formatted value ≥100,000 = high risk.
 *
 * @param allowance - 原始授权额度（bigint 类型）
 * @param allowance - Raw allowance value (bigint type)
 * @param formattedAllowance - 按 decimals 格式化后的数值
 * @param formattedAllowance - Formatted numeric value based on decimals
 * @returns 风险等级：unlimited / high / normal
 * @returns Risk level: unlimited / high / normal
 */
function getRiskLevel(allowance: bigint, formattedAllowance: number) {
  if (allowance >= unlimitedThreshold) {
    return "unlimited" as const;
  }

  if (formattedAllowance >= 100_000) {
    return "high" as const;
  }

  return "normal" as const;
}

/**
 * 风险原因描述 — 根据风险等级生成对应的人类可读说明
 * Risk reason generator — generate human-readable description based on risk level
 *
 * 为前端展示提供每种风险等级对应的说明文本，帮助用户理解潜在安全影响。
 * Provides descriptive text for each risk level to help users understand potential security impact.
 *
 * @param riskLevel - 风险等级枚举值
 * @param riskLevel - Risk level enum value
 * @returns 风险原因的英文描述文本
 * @returns English description text for risk reason
 */
function getRiskReason(riskLevel: ApprovalRow["riskLevel"]) {
  if (riskLevel === "unlimited") {
    return "Unlimited allowance can drain this token if the spender is compromised.";
  }

  if (riskLevel === "high") {
    return "Large allowance should be reviewed and reduced when no longer needed.";
  }

  return "Allowance is bounded and below the current high-risk threshold.";
}

/**
 * 授权检查错误规范化 — 将异常转换为统一的 API 错误响应格式
 * Approval check error normalizer — convert exceptions into unified API error response format
 *
 * 根据错误消息内容识别常见错误类型（Alchemy 未配置、链不支持、通用失败）并映射状态码。
 * Identifies common error types (Alchemy not configured, unsupported chain, general failure) from error messages and maps status codes.
 *
 * @param error - 捕获的异常对象
 * @param error - Caught exception object
 * @returns 包含状态码、错误代码、消息和提示的标准化错误对象
 * @returns Standardized error object with status, code, message, and hint
 */
function normalizeApprovalError(error: unknown) {
  const message = getErrorMessage(error);

  if (/ALCHEMY_.*required/i.test(message)) {
    return {
      status: 503,
      code: "ALCHEMY_RPC_NOT_CONFIGURED",
      message: "Alchemy RPC is required for approval risk checks.",
      hint: message,
    };
  }

  if (/unsupported alchemy token chain/i.test(message)) {
    return {
      status: 400,
      code: "UNSUPPORTED_CHAIN",
      message: "Approval checks are not enabled for this chain.",
      hint: "Use Ethereum, Sepolia, Base, or Arbitrum for the MVP demo.",
    };
  }

  return {
    status: 502,
    code: "APPROVAL_CHECK_FAILED",
    message: "Failed to check token allowances.",
    hint: "Check the configured Alchemy RPC URL and provider quota.",
  };
}

/**
 * GET 请求处理 — 查询指定钱包的 Token 授权风险概况
 * GET request handler — query token approval risk overview for a wallet address
 *
 * 通过 Alchemy Token API 获取非零余额 Token 列表，使用 multicall 批量查询对已知 Spender 的授权额度，
 * 并按风险等级从高到低排序返回结果。
 * Gets non-zero balance token list via Alchemy Token API, uses multicall to batch query allowances
 * against known spenders, and returns results sorted by risk level descending.
 *
 * 查询参数：
 * Query parameters:
 *  - chainId: 目标链 ID（必填，必须是 Alchemy 支持的链）
 *  - chainId: Target chain ID (required, must be Alchemy-supported chain)
 *
 * 返回内容：
 * Response content:
 *  - 扫描的 Token 数量和检查的 Spender 列表
 *  - Scanned token count and checked spender list
 *  - 每条授权记录的详细信息（token、spender、allowance、风险等级）
 *  - Detailed per-approval info (token, spender, allowance, risk level)
 *  - 风险汇总统计（total / unlimited / high / normal）
 *  - Risk summary statistics (total / unlimited / high / normal)
 *
 * @param request - 包含 chainId 查询参数的 HTTP 请求
 * @param request - HTTP request containing chainId query parameter
 * @param context - 包含钱包地址参数的路由上下文
 * @param context - Route context with wallet address parameter
 * @returns 授权风险检查结果 JSON 或标准化错误响应
 * @returns Approval risk check result JSON or standardized error response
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
    const owner = getAddress(addressInput);
    const chainConfig = getAlchemyChainConfig(chainId);
    const publicClient = getAlchemyPublicClient(chainId);
    const knownSpenders = getKnownSpenders(chainId);
    const tokens = await getAlchemyTokenBalances({
      address: owner,
      chainId,
      maxTokens: Number.isFinite(maxApprovalTokens) ? maxApprovalTokens : 25,
    });

    const allowanceCalls = tokens.flatMap((token) =>
      knownSpenders.map((spender) => ({
        token,
        spender,
        contract: {
          address: token.contractAddress,
          abi: erc20Abi,
          functionName: "allowance" as const,
          args: [owner, spender.address] as const,
        },
      })),
    );

    const allowanceResults = await publicClient.multicall({
      contracts: allowanceCalls.map((call) => call.contract),
      allowFailure: true,
    });

    const rows = allowanceCalls
      .map((call, index) => {
        const result = allowanceResults[index];

        if (!result || result.status !== "success") {
          return null;
        }

        const allowance = result.result as bigint;

        if (allowance === BigInt(0)) {
          return null;
        }

        const allowanceFormatted = formatUnits(allowance, call.token.decimals);
        const numericAllowance = Number(allowanceFormatted);
        const riskLevel = getRiskLevel(
          allowance,
          Number.isFinite(numericAllowance)
            ? numericAllowance
            : Number.MAX_SAFE_INTEGER,
        );

        return {
          tokenAddress: call.token.contractAddress,
          tokenSymbol: call.token.symbol,
          tokenDecimals: call.token.decimals,
          spender: call.spender.address,
          spenderLabel: call.spender.label,
          allowanceRaw: allowance.toString(),
          allowanceFormatted,
          riskLevel,
          riskReason: getRiskReason(riskLevel),
          explorerUrl: `${chainConfig.chain.blockExplorers.default.url}/token/${call.token.contractAddress}?a=${owner}`,
        } satisfies ApprovalRow;
      })
      .filter((item): item is ApprovalRow => item !== null)
      .sort((a, b) => {
        const riskWeight = { unlimited: 3, high: 2, normal: 1 };
        return riskWeight[b.riskLevel] - riskWeight[a.riskLevel];
      });

    return NextResponse.json({
      requestId,
      address: owner,
      chainId,
      network: chainConfig.chain.name,
      source: "alchemy_token_balances+known_spenders+allowance",
      coverageNotice:
        "MVP checks current allowances for tokens with non-zero balances against configured known spenders. It is not a full historical approval index.",
      scannedTokens: tokens.length,
      checkedSpenders: knownSpenders,
      approvals: rows,
      summary: {
        total: rows.length,
        unlimited: rows.filter((item) => item.riskLevel === "unlimited").length,
        high: rows.filter((item) => item.riskLevel === "high").length,
        normal: rows.filter((item) => item.riskLevel === "normal").length,
      },
    });
  } catch (error) {
    const normalizedError = normalizeApprovalError(error);

    console.error("[approvals.check] failed", {
      requestId,
      address: addressInput,
      code: normalizedError.code,
      message: getErrorMessage(error),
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
