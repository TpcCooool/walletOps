import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/wallets/[address]/transactions/route";
import { etherscanApi } from "@/lib/api/server";

vi.mock("@/lib/api/server", () => ({
  etherscanApi: {
    get: vi.fn(),
  },
}));

const mockedGet = vi.mocked(etherscanApi.get);

describe("GET /api/wallets/[address]/transactions", () => {
  beforeEach(() => {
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
  });

  it("returns 500 when etherscan returns logical error", async () => {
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

    expect(response.status).toBe(500);
    expect(payload.code).toBe("TXS_FETCH_FAILED");
  });
});
