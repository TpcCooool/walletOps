import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/wallets/[address]/tokens/route";

const fetchMock = vi.fn();

describe("GET /api/wallets/[address]/tokens", () => {
  beforeEach(() => {
    process.env.ALCHEMY_MAINNET_RPC_URL = "https://eth-mainnet.g.alchemy.com/v2/test";
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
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
    fetchMock.mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        method: string;
        params: unknown[];
      };

      if (body.method === "alchemy_getTokenBalances") {
        return Response.json({
          jsonrpc: "2.0",
          id: 1,
          result: {
            address: body.params[0],
            tokenBalances: [
              {
                contractAddress: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
                tokenBalance: "0x1e8480",
                error: null,
              },
              {
                contractAddress: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
                tokenBalance: "0x0",
                error: null,
              },
            ],
          },
        });
      }

      return Response.json({
        jsonrpc: "2.0",
        id: 1,
        result: {
          decimals: 6,
          logo: null,
          name: "Tether USD",
          symbol: "USDT",
        },
      });
    });

    const response = await GET(new Request("http://localhost/api"), {
      params: Promise.resolve({
        address: "0x000000000000000000000000000000000000dead",
      }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.source).toBe("alchemy_getTokenBalances+alchemy_getTokenMetadata+token_risk");
    expect(payload.tokens).toHaveLength(1);
    expect(payload.tokens[0].symbol).toBe("USDT");
    expect(payload.tokens[0].formattedBalance).toBe("2");
    expect(payload.tokens[0].riskLevel).toBe("safe");
  });

  it("returns provider errors when Alchemy fails", async () => {
    fetchMock.mockRejectedValue(new Error("network error"));

    const response = await GET(new Request("http://localhost/api"), {
      params: Promise.resolve({
        address: "0x000000000000000000000000000000000000dead",
      }),
    });
    const payload = await response.json();

    expect(response.status).toBe(502);
    expect(payload.code).toBe("TOKEN_BALANCE_FETCH_FAILED");
  });
});
