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

// Uniswap V3 SwapRouter02 is deployed at the same address on Arbitrum,
// Optimism, Polygon, and Base.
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

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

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

function getRiskLevel(allowance: bigint, formattedAllowance: number) {
  if (allowance >= unlimitedThreshold) {
    return "unlimited" as const;
  }

  if (formattedAllowance >= 100_000) {
    return "high" as const;
  }

  return "normal" as const;
}

function getRiskReason(riskLevel: ApprovalRow["riskLevel"]) {
  if (riskLevel === "unlimited") {
    return "Unlimited allowance can drain this token if the spender is compromised.";
  }

  if (riskLevel === "high") {
    return "Large allowance should be reviewed and reduced when no longer needed.";
  }

  return "Allowance is bounded and below the current high-risk threshold.";
}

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

    // Use a single multicall instead of N parallel readContract calls. This
    // avoids provider rate limits (HTTP 429 from hundreds of concurrent reads)
    // and, with allowFailure, tolerates non-standard "tokens" (spam/proxy
    // contracts surfaced by the balances API) whose allowance() reverts —
    // otherwise one bad token would fail the entire chain scan.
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
