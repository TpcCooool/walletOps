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
import { apiError } from "@/lib/api/response";

const mainnetRpcUrl =
  process.env.MAINNET_RPC_URL?.trim() ||
  process.env.NEXT_PUBLIC_MAINNET_RPC_URL?.trim() ||
  "https://eth.llamarpc.com";

const approvalsLookbackBlocks = Number(
  process.env.APPROVALS_LOOKBACK_BLOCKS?.trim() || "50000",
);
const approvalsIndexerUrl = process.env.APPROVALS_INDEXER_URL?.trim();
const approvalsIndexerApiKey = process.env.APPROVALS_INDEXER_API_KEY?.trim();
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
  riskReason: string;
  explorerUrl: string;
};

type ApprovalScanError = {
  status: number;
  code: string;
  message: string;
  hint?: string;
};

type ApprovalScanSource = "indexer+allowance" | "rpc_logs+allowance";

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

function getRiskReason(riskLevel: ApprovalRow["riskLevel"]) {
  if (riskLevel === "unlimited") {
    return "Unlimited allowance can drain all wallet balance for this token if spender is compromised.";
  }

  if (riskLevel === "high") {
    return "Large allowance can still materially impact wallet funds and should be periodically reviewed.";
  }

  return "Allowance appears bounded and relatively low compared to common risk thresholds.";
}

type ApprovalPair = {
  tokenAddress: Address;
  spender: Address;
};

function parseApprovalPair(entry: unknown): ApprovalPair | null {
  if (!entry || typeof entry !== "object") {
    return null;
  }

  const value = entry as { tokenAddress?: unknown; spender?: unknown };
  if (typeof value.tokenAddress !== "string" || typeof value.spender !== "string") {
    return null;
  }
  if (!isAddress(value.tokenAddress) || !isAddress(value.spender)) {
    return null;
  }

  return {
    tokenAddress: getAddress(value.tokenAddress),
    spender: getAddress(value.spender),
  };
}

function dedupeApprovalPairs(pairs: ApprovalPair[]) {
  const result = new Map<string, ApprovalPair>();
  for (const pair of pairs) {
    const key = `${pair.tokenAddress}:${pair.spender}`;
    if (!result.has(key)) {
      result.set(key, pair);
    }
  }

  return Array.from(result.values()).slice(0, maxApprovalsToScan);
}

async function loadApprovalsFromIndexer(owner: Address): Promise<ApprovalPair[]> {
  if (!approvalsIndexerUrl) {
    return [];
  }

  const url = new URL(approvalsIndexerUrl);
  url.searchParams.set("owner", owner);
  url.searchParams.set("chainId", String(mainnet.id));
  url.searchParams.set("limit", String(maxApprovalsToScan));

  const response = await fetch(url, {
    headers: {
      ...(approvalsIndexerApiKey ? { Authorization: `Bearer ${approvalsIndexerApiKey}` } : {}),
    },
    next: { revalidate: 0 },
  });

  if (!response.ok) {
    throw new Error(`Indexer request failed with HTTP ${response.status}`);
  }

  const payload = (await response.json()) as
    | { approvals?: unknown; items?: unknown }
    | unknown[];
  const rawItems = Array.isArray(payload)
    ? payload
    : Array.isArray(payload.approvals)
      ? payload.approvals
      : Array.isArray(payload.items)
        ? payload.items
        : [];

  const pairs = rawItems
    .map(parseApprovalPair)
    .filter((item): item is ApprovalPair => item !== null);

  return dedupeApprovalPairs(pairs);
}

async function loadApprovalsFromRpcLogs(owner: Address) {
  const latestBlock = await publicClient.getBlockNumber();
  const fromBlock =
    latestBlock > BigInt(safeApprovalsLookbackBlocks)
      ? latestBlock - BigInt(safeApprovalsLookbackBlocks)
      : BigInt(0);

  const logs = await publicClient.getLogs({
    event: approvalEvent,
    fromBlock,
    toBlock: "latest",
    args: {
      owner,
    },
  });

  const latestApprovals = new Map<string, ApprovalPair>();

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

  return {
    fromBlock,
    toBlock: latestBlock,
    pairs: Array.from(latestApprovals.values()),
  };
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
    const owner = getAddress(address);
    console.info("[approvals.scan] start", {
      requestId,
      owner,
      rpc: getRpcLabel(),
      lookbackBlocks: safeApprovalsLookbackBlocks,
      maxApprovalsToScan,
    });
    let scanSource: ApprovalScanSource = "rpc_logs+allowance";
    let scanPairs: ApprovalPair[] = [];
    let fromBlock = BigInt(0);
    let toBlock = await publicClient.getBlockNumber();

    try {
      const indexerPairs = await loadApprovalsFromIndexer(owner);
      if (indexerPairs.length > 0) {
        scanSource = "indexer+allowance";
        scanPairs = indexerPairs;
      }
    } catch (indexerError) {
      console.warn("[approvals.scan] indexer unavailable, fallback to logs", {
        requestId,
        owner,
        error: getErrorMessage(indexerError),
      });
    }

    if (scanPairs.length === 0) {
      const fallbackScan = await loadApprovalsFromRpcLogs(owner);
      scanPairs = fallbackScan.pairs;
      fromBlock = fallbackScan.fromBlock;
      toBlock = fallbackScan.toBlock;
      console.info("[approvals.scan] logs fetched", {
        requestId,
        owner,
        fromBlock: fromBlock.toString(),
        toBlock: toBlock.toString(),
        pairCount: scanPairs.length,
      });
    }

    const approvals = await Promise.all(
      Array.from(scanPairs.values()).map(async ({ tokenAddress, spender }) => {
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
        const riskLevel = getRiskLevel(
          allowance,
          Number.isFinite(numericAllowance) ? numericAllowance : Number.MAX_SAFE_INTEGER,
        );

        return {
          tokenAddress,
          tokenSymbol: symbol,
          tokenDecimals: decimals,
          spender,
          allowanceRaw: allowance.toString(),
          allowanceFormatted: formattedAllowance,
          riskLevel,
          riskReason: getRiskReason(riskLevel),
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
      source: scanSource,
      approvals: rows.length,
      unlimited: rows.filter((item) => item.riskLevel === "unlimited").length,
      high: rows.filter((item) => item.riskLevel === "high").length,
      normal: rows.filter((item) => item.riskLevel === "normal").length,
    });

    return NextResponse.json({
      requestId,
      address: owner,
      source: scanSource,
      chainId: mainnet.id,
      scannedFromBlock: fromBlock.toString(),
      scannedToBlock: toBlock.toString(),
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
