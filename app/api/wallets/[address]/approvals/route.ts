"use server";

import { NextResponse } from "next/server";
import {
  createPublicClient,
  erc20Abi,
  formatUnits,
  getAddress,
  http,
  isAddress,
  parseAbiItem,
  type Address,
} from "viem";
import { mainnet } from "viem/chains";

const mainnetRpcUrl =
  process.env.MAINNET_RPC_URL?.trim() ||
  process.env.NEXT_PUBLIC_MAINNET_RPC_URL?.trim() ||
  "https://eth.llamarpc.com";

const approvalsLookbackBlocks = Number(
  process.env.APPROVALS_LOOKBACK_BLOCKS?.trim() || "300000",
);
const safeApprovalsLookbackBlocks =
  Number.isFinite(approvalsLookbackBlocks) && approvalsLookbackBlocks >= 0
    ? Math.floor(approvalsLookbackBlocks)
    : 300000;

const publicClient = createPublicClient({
  chain: mainnet,
  transport: http(mainnetRpcUrl),
});

const approvalEvent = parseAbiItem(
  "event Approval(address indexed owner, address indexed spender, uint256 value)",
);

const maxApprovalsToScan = 30;
const unlimitedThreshold = BigInt(
  "0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
);

type ApprovalRow = {
  tokenAddress: Address;
  tokenSymbol: string;
  tokenDecimals: number;
  spender: Address;
  allowanceRaw: string;
  allowanceFormatted: string;
  riskLevel: "unlimited" | "high" | "normal";
  explorerUrl: string;
};

type ApprovalScanError = {
  status: number;
  code: string;
  message: string;
  hint?: string;
};

function createRequestId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function getRpcLabel() {
  try {
    const url = new URL(mainnetRpcUrl);

    if (url.pathname.startsWith("/v2/")) {
      return `${url.origin}/v2/[redacted]`;
    }

    return url.origin;
  } catch {
    return "configured mainnet RPC";
  }
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

function sanitizeLogMessage(message: string) {
  return message
    .replace(/https:\/\/[^/\s"]+\/v2\/[^\s"]+/g, (match) => {
      const url = new URL(match);
      return `${url.origin}/v2/[redacted]`;
    })
    .replace(/apikey=[^&\s"]+/gi, "apikey=[redacted]");
}

function normalizeApprovalScanError(error: unknown): ApprovalScanError {
  const message = getErrorMessage(error);

  if (
    /eth_getLogs/i.test(message) &&
    /(block range|range should work|free tier|up to \d+ block)/i.test(message)
  ) {
    return {
      status: 502,
      code: "RPC_LOG_RANGE_LIMIT",
      message:
        "Approval scan failed because the Ethereum RPC rejected the log scan range.",
      hint: `Reduce APPROVALS_LOOKBACK_BLOCKS (currently ${safeApprovalsLookbackBlocks}) or configure an indexed/paid provider for broad approval scans.`,
    };
  }

  if (
    /(network|timeout|TLS|ECONNRESET|ENOTFOUND|fetch failed|socket disconnected)/i.test(
      message,
    )
  ) {
    return {
      status: 502,
      code: "RPC_UNAVAILABLE",
      message:
        "Approval scan failed because the Ethereum RPC provider is currently unreachable.",
      hint: "Check MAINNET_RPC_URL or NEXT_PUBLIC_MAINNET_RPC_URL and retry.",
    };
  }

  return {
    status: 500,
    code: "APPROVAL_SCAN_FAILED",
    message: "Approval scan failed unexpectedly.",
    hint: "Check the server log entry with the returned requestId for details.",
  };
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

async function getTokenMetadata(tokenAddress: Address) {
  try {
    const [symbol, decimals] = await Promise.all([
      publicClient.readContract({
        address: tokenAddress,
        abi: erc20Abi,
        functionName: "symbol",
      }),
      publicClient.readContract({
        address: tokenAddress,
        abi: erc20Abi,
        functionName: "decimals",
      }),
    ]);

    return {
      symbol,
      decimals,
    };
  } catch {
    return {
      symbol: "UNKNOWN",
      decimals: 18,
    };
  }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ address: string }> },
) {
  const { address } = await params;
  const requestId = createRequestId();

  if (!isAddress(address)) {
    console.warn("[approvals.scan] invalid address", { requestId, address });
    return NextResponse.json(
      {
        error: "Invalid address format",
        code: "INVALID_ADDRESS",
        requestId,
      },
      { status: 400 },
    );
  }

  try {
    const owner = getAddress(address);
    console.info("[approvals.scan] start", {
      requestId,
      owner,
      rpc: getRpcLabel(),
      lookbackBlocks: safeApprovalsLookbackBlocks,
      maxApprovalsToScan,
    });

    const latestBlock = await publicClient.getBlockNumber();
    const fromBlock =
      latestBlock > BigInt(safeApprovalsLookbackBlocks)
        ? latestBlock - BigInt(safeApprovalsLookbackBlocks)
        : BigInt(0);

    console.info("[approvals.scan] fetching logs", {
      requestId,
      owner,
      fromBlock: fromBlock.toString(),
      toBlock: latestBlock.toString(),
    });

    const logs = await publicClient.getLogs({
      event: approvalEvent,
      fromBlock,
      toBlock: "latest",
      args: {
        owner,
      },
    });

    console.info("[approvals.scan] logs fetched", {
      requestId,
      owner,
      logCount: logs.length,
    });

    const latestApprovals = new Map<string, { tokenAddress: Address; spender: Address }>();

    for (const log of logs.reverse()) {
      const tokenAddress = getAddress(log.address);
      const spender = log.args.spender ? getAddress(log.args.spender) : null;

      if (!spender) {
        continue;
      }

      const mapKey = `${tokenAddress}:${spender}`;

      if (!latestApprovals.has(mapKey)) {
        latestApprovals.set(mapKey, { tokenAddress, spender });
      }

      if (latestApprovals.size >= maxApprovalsToScan) {
        break;
      }
    }

    const approvals = await Promise.all(
      Array.from(latestApprovals.values()).map(async ({ tokenAddress, spender }) => {
        const [{ symbol, decimals }, allowance] = await Promise.all([
          getTokenMetadata(tokenAddress),
          publicClient.readContract({
            address: tokenAddress,
            abi: erc20Abi,
            functionName: "allowance",
            args: [owner, spender],
          }),
        ]);

        if (allowance === BigInt(0)) {
          return null;
        }

        const formattedAllowance = formatUnits(allowance, decimals);
        const numericAllowance = Number(formattedAllowance);

        return {
          tokenAddress,
          tokenSymbol: symbol,
          tokenDecimals: decimals,
          spender,
          allowanceRaw: allowance.toString(),
          allowanceFormatted: formattedAllowance,
          riskLevel: getRiskLevel(
            allowance,
            Number.isFinite(numericAllowance) ? numericAllowance : Number.MAX_SAFE_INTEGER,
          ),
          explorerUrl: `${mainnet.blockExplorers.default.url}/token/${tokenAddress}?a=${owner}`,
        } satisfies ApprovalRow;
      }),
    );

    const rows = approvals
      .filter((item): item is ApprovalRow => item !== null)
      .sort((a, b) => {
        const riskWeight = { unlimited: 3, high: 2, normal: 1 };
        return riskWeight[b.riskLevel] - riskWeight[a.riskLevel];
      });

    console.info("[approvals.scan] complete", {
      requestId,
      owner,
      approvals: rows.length,
      unlimited: rows.filter((item) => item.riskLevel === "unlimited").length,
      high: rows.filter((item) => item.riskLevel === "high").length,
      normal: rows.filter((item) => item.riskLevel === "normal").length,
    });

    return NextResponse.json({
      address: owner,
      scannedFromBlock: fromBlock.toString(),
      scannedToBlock: latestBlock.toString(),
      approvals: rows,
      summary: {
        total: rows.length,
        unlimited: rows.filter((item) => item.riskLevel === "unlimited").length,
        high: rows.filter((item) => item.riskLevel === "high").length,
        normal: rows.filter((item) => item.riskLevel === "normal").length,
      },
    });
  } catch (error) {
    const normalizedError = normalizeApprovalScanError(error);
    const rawMessage = getErrorMessage(error);

    console.error("[approvals.scan] failed", {
      requestId,
      code: normalizedError.code,
      status: normalizedError.status,
      rpc: getRpcLabel(),
      lookbackBlocks: safeApprovalsLookbackBlocks,
      message: sanitizeLogMessage(rawMessage),
    });

    return NextResponse.json(
      {
        error: normalizedError.message,
        message: normalizedError.message,
        hint: normalizedError.hint,
        code: normalizedError.code,
        requestId,
      },
      { status: normalizedError.status },
    );
  }
}
