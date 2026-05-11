import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/wallets/[address]/tokens/route";
import { etherscanApi } from "@/lib/api/server";

vi.mock("@/lib/api/server", () => ({
  etherscanApi: {
    get: vi.fn(),
  },
}));

const mockedGet = vi.mocked(etherscanApi.get);

describe("GET /api/wallets/[address]/tokens", () => {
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

  it("filters out zero balances and keeps non-zero token balances", async () => {
    mockedGet.mockImplementation(async (_url, config) => {
      const contract = String(config?.params?.contractaddress ?? "").toLowerCase();
      if (contract === "0xdac17f958d2ee523a2206206994597c13d831ec7") {
        return {
          data: { status: "1", result: "2000000" },
        } as never;
      }
      return {
        data: { status: "1", result: "0" },
      } as never;
    });

    const response = await GET(new Request("http://localhost/api"), {
      params: Promise.resolve({
        address: "0x000000000000000000000000000000000000dead",
      }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.tokens).toHaveLength(1);
    expect(payload.tokens[0].symbol).toBe("USDT");
    expect(payload.tokens[0].formattedBalance).toBe("2");
  });

  it("returns empty token list when all upstream requests fail", async () => {
    mockedGet.mockRejectedValue(new Error("network error"));

    const response = await GET(new Request("http://localhost/api"), {
      params: Promise.resolve({
        address: "0x000000000000000000000000000000000000dead",
      }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.tokens).toEqual([]);
  });
});
