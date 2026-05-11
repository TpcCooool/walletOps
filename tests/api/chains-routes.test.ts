import { beforeEach, describe, expect, it, vi } from "vitest";
import * as contractSnapshot from "@/lib/contract-snapshot";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getNetwork } from "@/app/api/chains/[chainId]/network/route";
import { GET as getWallet } from "@/app/api/chains/[chainId]/wallet/[address]/route";
import { GET as getWalletTx } from "@/app/api/chains/[chainId]/wallet/[address]/transactions/route";
import { GET as getContract } from "@/app/api/chains/[chainId]/contracts/[address]/route";
import { GET as getEvents } from "@/app/api/chains/[chainId]/events/route";

vi.mock("@/lib/contract-snapshot", () => ({
  getNetworkSnapshot: vi.fn(),
  getWalletSnapshot: vi.fn(),
  getWalletTransactions: vi.fn(),
  getContractStateSnapshot: vi.fn(),
  getPublicClient: vi.fn(),
  getChainLogs: vi.fn(),
}));

const mocked = vi.mocked(contractSnapshot);

describe("GET /api/health", () => {
  it("returns healthy status", async () => {
    const response = await getHealth(new Request("http://localhost/api/health"));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.ok).toBe(true);
    expect(payload.service).toBe("web3-contract-dashboard");
  });
});

describe("GET /api/chains/* routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("network route returns data", async () => {
    mocked.getNetworkSnapshot.mockResolvedValueOnce({
      chainId: 1,
      blockNumber: "100",
      gasPriceWei: "1",
      gasPriceGwei: "0.000000001",
      explorerUrl: "https://etherscan.io",
      rpcHost: "example-rpc.com",
    });

    const response = await getNetwork(
      new Request("http://localhost/api/chains/1/network"),
      { params: Promise.resolve({ chainId: "1" }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.chainId).toBe(1);
    expect(payload.blockNumber).toBe("100");
  });

  it("network route returns 400 when snapshot fails", async () => {
    mocked.getNetworkSnapshot.mockRejectedValueOnce(new Error("bad chain"));

    const response = await getNetwork(
      new Request("http://localhost/api/chains/999/network"),
      { params: Promise.resolve({ chainId: "999" }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.code).toBe("NETWORK_SNAPSHOT_FAILED");
  });

  it("wallet route returns data", async () => {
    mocked.getWalletSnapshot.mockResolvedValueOnce({
      address: "0x000000000000000000000000000000000000dead",
      balanceWei: "1",
      balanceEth: "0.000000000000000001",
      transactionCount: 0,
      explorerUrl: "https://etherscan.io/address/0x0",
    });

    const response = await getWallet(
      new Request("http://localhost/api/chains/1/wallet/0x0"),
      {
        params: Promise.resolve({
          chainId: "1",
          address: "0x000000000000000000000000000000000000dead",
        }),
      },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.address).toBe("0x000000000000000000000000000000000000dead");
  });

  it("wallet transactions route returns wrapped data", async () => {
    mocked.getWalletTransactions.mockResolvedValueOnce({
      address: "0x000000000000000000000000000000000000dead",
      explorerUrl: "https://etherscan.io/address/0x0",
      source: "etherscan",
      transactions: [],
    });

    const response = await getWalletTx(
      new Request("http://localhost/api/chains/1/wallet/0x0/transactions"),
      {
        params: Promise.resolve({
          chainId: "1",
          address: "0x000000000000000000000000000000000000dead",
        }),
      },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.transactions).toEqual([]);
  });

  it("contract route returns contract snapshot", async () => {
    mocked.getContractStateSnapshot.mockResolvedValueOnce({
      address: "0x000000000000000000000000000000000000dead",
      chainId: 1,
      hasBytecode: true,
      bytecodeSize: 100,
    } as never);

    const response = await getContract(
      new Request("http://localhost/api/chains/1/contracts/0x0"),
      {
        params: Promise.resolve({
          chainId: "1",
          address: "0x000000000000000000000000000000000000dead",
        }),
      },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.hasBytecode).toBe(true);
  });

  it("events route validates required address", async () => {
    mocked.getPublicClient.mockReturnValueOnce({
      client: { getBlockNumber: vi.fn().mockResolvedValue(BigInt(200)) },
    } as never);

    const response = await getEvents(
      new Request("http://localhost/api/chains/1/events"),
      { params: Promise.resolve({ chainId: "1" }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.code).toBe("MISSING_ADDRESS");
  });

  it("events route validates block range and returns logs", async () => {
    mocked.getPublicClient.mockReturnValue({
      client: { getBlockNumber: vi.fn().mockResolvedValue(BigInt(500)) },
    } as never);
    mocked.getChainLogs.mockResolvedValueOnce([
      { transactionHash: "0x1" },
      { transactionHash: "0x2" },
    ] as never);

    const response = await getEvents(
      new Request(
        "http://localhost/api/chains/1/events?address=0x000000000000000000000000000000000000dead&fromBlock=100&toBlock=110",
      ),
      { params: Promise.resolve({ chainId: "1" }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.count).toBe(2);
  });

  it("events route blocks too wide block window", async () => {
    mocked.getPublicClient.mockReturnValue({
      client: { getBlockNumber: vi.fn().mockResolvedValue(BigInt(2000)) },
    } as never);

    const response = await getEvents(
      new Request(
        "http://localhost/api/chains/1/events?address=0x000000000000000000000000000000000000dead&fromBlock=1&toBlock=2002",
      ),
      { params: Promise.resolve({ chainId: "1" }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.code).toBe("BLOCK_RANGE_TOO_WIDE");
  });
});
