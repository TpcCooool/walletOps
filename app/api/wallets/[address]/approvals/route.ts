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

  if (!isAddress(address)) {
    return NextResponse.json({ error: "Invalid address format" }, { status: 400 });
  }

  try {
    const owner = getAddress(address);
    const latestBlock = await publicClient.getBlockNumber();
    const fromBlock =
      latestBlock > BigInt(approvalsLookbackBlocks)
        ? latestBlock - BigInt(approvalsLookbackBlocks)
        : BigInt(0);

    const logs = await publicClient.getLogs({
      event: approvalEvent,
      fromBlock,
      toBlock: "latest",
      args: {
        owner,
      },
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
    console.error("Failed to scan approvals:", error);

    return NextResponse.json(
      { error: "Failed to scan approvals" },
      { status: 500 },
    );
  }
}
