import { NextResponse } from "next/server";
import { isAddress } from "viem";
import { etherscanApi } from "@/lib/api/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ address: string }> }
) {
  const resolvedParams = await params;
  const address = resolvedParams.address;

  if (!isAddress(address)) {
    return NextResponse.json(
      { error: "Invalid address format" },
      { status: 400 }
    );
  }

  try {
    const response = await etherscanApi.get("", {
      params: {
        module: "account",
        action: "txlist",
        address: address,
        startblock: 0,
        endblock: 99999999,
        page: 1,
        offset: 10, // Only fetch the 10 most recent transactions
        sort: "desc",
      },
    });

    if (response.data.status === "0" && response.data.message === "No transactions found") {
      return NextResponse.json({ address, transactions: [] });
    }

    if (response.data.status !== "1") {
      throw new Error(response.data.result || "Failed to fetch transactions");
    }

    return NextResponse.json({
      address,
      transactions: response.data.result,
    });
  } catch (error) {
    console.error("Failed to fetch transactions:", error);
    return NextResponse.json(
      { error: "Failed to fetch transactions" },
      { status: 500 }
    );
  }
}
