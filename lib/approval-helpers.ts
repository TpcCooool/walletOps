/**
 * 授权风险共享工具模块 — known spender 注册表、额度分级与错误归一化
 * Approval Risk Shared Helpers — known spender registry, allowance grading, error normalization
 *
 * 该模块集中了 L1（known spender）授权扫描链路上被多处复用的纯函数与常量，
 * 由 API 路由与 UI 共同引用，保证两端对"风险等级""错误码"的理解完全一致。
 * This module collects the pure functions and constants shared across the L1 (known spender)
 * approval scan path. Both the API routes and the UI reference it, guaranteeing that
 * "risk level" and "error code" mean exactly the same thing on either side.
 *
 * 主要能力：
 * Main capabilities:
 *  - known spender 注册表：跨链共享的 Uniswap Permit2，加上按 chainId 维护的
 *    Uniswap / 1inch / PancakeSwap 路由合约，并支持 APPROVAL_KNOWN_SPENDERS 环境变量扩展
 *    Known spender registry: chain-agnostic Uniswap Permit2, plus per-chainId Uniswap / 1inch /
 *    PancakeSwap routers, extensible through the APPROVAL_KNOWN_SPENDERS env var
 *  - 地址归一化与去重：统一转为 EIP-55 checksum 后按小写地址去重
 *    Address normalization and dedup: converted to EIP-55 checksum, then deduped by lowercase address
 *  - 额度分级：uint256 最大值 → unlimited；>= 100,000 → high；其余非零 → normal
 *    Allowance grading: uint256 max → unlimited; >= 100,000 → high; any other non-zero → normal
 *  - 错误归一化：把底层异常映射为稳定的 status / code / message / hint 结构，
 *    避免上游 provider 的原始报错直接泄露到客户端
 *    Error normalization: maps low-level exceptions onto a stable status / code / message / hint
 *    shape, so raw upstream provider errors never leak to the client
 */

import { getAddress, isAddress, type Address } from "viem";
import type { AlchemySupportedChainId } from "./alchemy-token-api";

export type KnownSpender = {
  address: Address;
  label: string;
};

export type RiskLevel = "unlimited" | "high" | "normal";

export type NormalizedApprovalError = {
  status: number;
  code: string;
  message: string;
  hint: string;
};

const DEFAULT_MAX_APPROVAL_TOKENS = 25;
const UINT256_MAX = BigInt(
  "0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
);
const HIGH_ALLOWANCE_THRESHOLD = 100_000;

const sharedKnownSpenders = [
  {
    address: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
    label: "Uniswap Permit2",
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

const chainKnownSpenders: Partial<
  Record<AlchemySupportedChainId, readonly { address: string; label: string }[]>
> = {
  1: [
    {
      address: "0xE592427A0AEce92De3Edee1F18E0157C05861564",
      label: "Uniswap V3 SwapRouter",
    },
    {
      address: "0xEf1c6E67703c7BD7107eed8303Fbe6EC2554BF6B",
      label: "Uniswap Universal Router",
    },
    oneInchAggregationRouterV5,
  ],
  10: [uniswapV3SwapRouter02, oneInchAggregationRouterV5],
  56: [
    {
      address: "0x10ED43C718714eb63d5aA57B78B54704E256024E",
      label: "PancakeSwap V2 Router",
    },
    {
      address: "0x13f4EA83D0bd40E75C8222255bc855a974568Dd4",
      label: "PancakeSwap V3 SmartRouter",
    },
    oneInchAggregationRouterV5,
  ],
  137: [uniswapV3SwapRouter02, oneInchAggregationRouterV5],
  8453: [uniswapV3SwapRouter02],
  42161: [uniswapV3SwapRouter02, oneInchAggregationRouterV5],
};

export function getMaxApprovalTokens(
  configuredValue = process.env.APPROVALS_MAX_TOKENS,
): number {
  const parsedValue = Number(configuredValue?.trim());

  if (
    !Number.isFinite(parsedValue) ||
    !Number.isSafeInteger(parsedValue) ||
    parsedValue <= 0
  ) {
    return DEFAULT_MAX_APPROVAL_TOKENS;
  }

  return parsedValue;
}

export function parseKnownSpender(value: string): KnownSpender | null {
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

export function getConfiguredKnownSpenders(): KnownSpender[] {
  const rawValue = process.env.APPROVAL_KNOWN_SPENDERS?.trim();

  if (!rawValue) {
    return [];
  }

  return rawValue
    .split(",")
    .map((item) => parseKnownSpender(item.trim()))
    .filter((item): item is KnownSpender => item !== null);
}

export function getKnownSpenders(
  chainId: AlchemySupportedChainId,
): KnownSpender[] {
  const spenders = [...sharedKnownSpenders, ...(chainKnownSpenders[chainId] ?? [])]
    .map((spender) => ({
      address: getAddress(spender.address),
      label: spender.label,
    }))
    .concat(getConfiguredKnownSpenders());
  const deduped = new Map<string, KnownSpender>();

  for (const spender of spenders) {
    deduped.set(spender.address.toLowerCase(), spender);
  }

  return Array.from(deduped.values());
}

export function getRiskLevel(
  allowanceRaw: bigint,
  numericAllowance: number,
): RiskLevel {
  if (allowanceRaw === UINT256_MAX) {
    return "unlimited";
  }

  if (
    Number.isFinite(numericAllowance) &&
    numericAllowance >= HIGH_ALLOWANCE_THRESHOLD
  ) {
    return "high";
  }

  return "normal";
}

export function getRiskReason(level: RiskLevel): string {
  if (level === "unlimited") {
    return "Unlimited allowance can drain this token if the spender is compromised.";
  }

  if (level === "high") {
    return "Large allowance should be reviewed and reduced when no longer needed.";
  }

  return "Allowance is bounded and below the current high-risk threshold.";
}

export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function normalizeApprovalError(
  error: unknown,
): NormalizedApprovalError {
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
