import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/wallets/[address]/transactions/route";
import { getAlchemyAssetTransfers } from "@/lib/alchemy-token-api";
import { etherscanApi } from "@/lib/api/server";

vi.mock("@/lib/alchemy-token-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/alchemy-token-api")>();
  return {
    ...actual,
    getAlchemyAssetTransfers: vi.fn(),
  };
});

vi.mock("@/lib/api/server", () => ({
  etherscanApi: {
    get: vi.fn(),
  },
}));

const mockedGetAlchemyAssetTransfers = vi.mocked(getAlchemyAssetTransfers);
const mockedGet = vi.mocked(etherscanApi.get);

describe("GET /api/wallets/[address]/transactions", () => {
  beforeEach(() => {
    process.env.ETHERSCAN_API_KEY = "test-key";
    mockedGetAlchemyAssetTransfers.mockReset();
    mockedGetAlchemyAssetTransfers.mockRejectedValue(new Error("Alchemy unavailable"));
    mockedGet.mockReset();
  });

  it("returns 400 for invalid address", async () => {
    const response = await GET(new Request("http://localhost/api"), {
      params: Promise.resolve({ address: "invalid" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.code).toBe("INVALID_ADDRESS");
  });

  it("returns alchemy asset transfers when rpc history is available", async () => {
    mockedGetAlchemyAssetTransfers.mockResolvedValueOnce([
      {
        blockNumber: "1",
        timeStamp: "1700000000",
        hash: "0x123",
        from: "0x000000000000000000000000000000000000dead",
        to: "0x0000000000000000000000000000000000000001",
        value: "0",
        isError: "0",
        txreceipt_status: "1",
        functionName: "erc20",
        input: "0x",
        asset: "USDC",
        valueFormatted: "12.5",
        category: "erc20",
        contractAddress: "0x0000000000000000000000000000000000000002",
      },
    ]);

    const response = await GET(new Request("http://localhost/api?chainId=1"), {
      params: Promise.resolve({
        address: "0x000000000000000000000000000000000000dead",
      }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.source).toBe("alchemy_getAssetTransfers");
    expect(payload.transactions[0].asset).toBe("USDC");
    expect(mockedGet).not.toHaveBeenCalled();
  });

  it("returns empty list when no transactions found", async () => {
    mockedGet.mockResolvedValueOnce({
      data: {
        status: "0",
        message: "No transactions found",
      },
    } as never);

    const response = await GET(new Request("http://localhost/api"), {
      params: Promise.resolve({
        address: "0x000000000000000000000000000000000000dead",
      }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.address).toBe("0x000000000000000000000000000000000000dead");
    expect(payload.transactions).toEqual([]);
  });

  it("returns transactions for successful etherscan response", async () => {
    mockedGet.mockResolvedValueOnce({
      data: {
        status: "1",
        result: [{ hash: "0x123" }],
      },
    } as never);

    const response = await GET(new Request("http://localhost/api"), {
      params: Promise.resolve({
        address: "0x000000000000000000000000000000000000dead",
      }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.transactions).toHaveLength(1);
    expect(payload.transactions[0].hash).toBe("0x123");
    expect(mockedGet).toHaveBeenCalledWith("", {
      params: expect.objectContaining({
        chainid: 1,
      }),
    });
  });

  it("uses chainId query param when provided", async () => {
    mockedGet.mockResolvedValueOnce({
      data: {
        status: "1",
        result: [],
      },
    } as never);

    const response = await GET(
      new Request("http://localhost/api?chainId=8453"),
      {
        params: Promise.resolve({
          address: "0x000000000000000000000000000000000000dead",
        }),
      },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.chainId).toBe(8453);
    expect(mockedGet).toHaveBeenCalledWith("", {
      params: expect.objectContaining({
        chainid: 8453,
      }),
    });
  });

  it("returns 429 when etherscan rate limits", async () => {
    mockedGet.mockResolvedValueOnce({
      data: {
        status: "0",
        message: "NOTOK",
        result: "rate limit",
      },
    } as never);

    const response = await GET(new Request("http://localhost/api"), {
      params: Promise.resolve({
        address: "0x000000000000000000000000000000000000dead",
      }),
    });
    const payload = await response.json();

    expect(response.status).toBe(429);
    expect(payload.code).toBe("ETHERSCAN_RATE_LIMITED");
    expect(payload.message).toBe("rate limit");
  });

  it("returns 503 when no transaction history provider is available", async () => {
    delete process.env.ETHERSCAN_API_KEY;

    const response = await GET(new Request("http://localhost/api"), {
      params: Promise.resolve({
        address: "0x000000000000000000000000000000000000dead",
      }),
    });
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(payload.code).toBe("TRANSACTION_HISTORY_PROVIDER_MISSING");
  });
});
