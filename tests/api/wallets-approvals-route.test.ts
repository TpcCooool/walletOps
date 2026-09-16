import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/wallets/[address]/approvals/route";
import {
  getAlchemyPublicClient,
  getAlchemyTokenBalances,
} from "@/lib/alchemy-token-api";
import {
  getApprovalHistoryConfig,
  scanApprovalHistory,
} from "@/lib/approval-history-scanner";
import * as approvalHistoryAccess from "@/lib/approval-history-access";
import { resetApprovalHistoryRateLimit } from "@/lib/approval-history-access";

vi.mock("@/lib/alchemy-token-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/alchemy-token-api")>();

  return {
    ...actual,
    getAlchemyPublicClient: vi.fn(),
    getAlchemyTokenBalances: vi.fn(),
  };
});

vi.mock("@/lib/approval-history-scanner", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/lib/approval-history-scanner")
  >();

  return {
    ...actual,
    getApprovalHistoryConfig: vi.fn(),
    scanApprovalHistory: vi.fn(),
  };
});

const mockedGetAlchemyPublicClient = vi.mocked(getAlchemyPublicClient);
const mockedGetAlchemyTokenBalances = vi.mocked(getAlchemyTokenBalances);
const mockedGetApprovalHistoryConfig = vi.mocked(getApprovalHistoryConfig);
const mockedScanApprovalHistory = vi.mocked(scanApprovalHistory);

const owner = "0x000000000000000000000000000000000000dEaD";
const tokenAddress = "0xdAC17F958D2ee523a2206206994597C13D831ec7";
const secondTokenAddress = "0x4200000000000000000000000000000000000006";
const uint256Max = BigInt(
  "0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
);
const permit2 = "0x000000000022D473030F116dDEE9F6B43aC78BA3";
const baseSwapRouter = "0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45";
const customSpender = "0x000000000000000000000000000000000000bEEF";
const discoveredSpender = "0x000000000000000000000000000000000000cafE";

function authenticatedHistoryRequest(url: string): Request {
  return new Request(url, {
    headers: { cookie: "web3_local_admin=1" },
  });
}

describe("GET /api/wallets/[address]/approvals", () => {
  const originalConfiguredSpenders = process.env.APPROVAL_KNOWN_SPENDERS;
  const multicall = vi.fn();
  const getBlockNumber = vi.fn();
  const getLogs = vi.fn();
  const publicClient = {
    multicall,
    getBlockNumber,
    getLogs,
  } as Pick<
    ReturnType<typeof getAlchemyPublicClient>,
    "multicall" | "getBlockNumber" | "getLogs"
  >;

  beforeEach(() => {
    delete process.env.APPROVAL_KNOWN_SPENDERS;
    mockedGetAlchemyPublicClient.mockReset();
    mockedGetAlchemyTokenBalances.mockReset();
    mockedGetApprovalHistoryConfig.mockReset();
    mockedScanApprovalHistory.mockReset();
    multicall.mockReset();
    getBlockNumber.mockReset();
    getLogs.mockReset();
    resetApprovalHistoryRateLimit();

    mockedGetAlchemyPublicClient.mockReturnValue(
      publicClient as ReturnType<typeof getAlchemyPublicClient>,
    );
    mockedGetAlchemyTokenBalances.mockResolvedValue([]);
    multicall.mockResolvedValue([]);
    getBlockNumber.mockResolvedValue(BigInt(1_000_000));
    getLogs.mockResolvedValue([]);
    mockedGetApprovalHistoryConfig.mockReturnValue({
      lookbackBlocks: 100_000,
      initialChunkBlocks: 10_000,
      minChunkBlocks: 100,
      maxChunkBlocks: 50_000,
      confirmations: 12,
      maxRetries: 3,
      maxTokens: 10,
      tokenConcurrency: 2,
      maxSpendersPerToken: 50,
      allowanceBatchSize: 100,
    });
  });

  afterEach(() => {
    if (originalConfiguredSpenders === undefined) {
      delete process.env.APPROVAL_KNOWN_SPENDERS;
    } else {
      process.env.APPROVAL_KNOWN_SPENDERS = originalConfiguredSpenders;
    }
  });

  it("returns 400 for invalid address without contacting Alchemy", async () => {
    const response = await GET(new Request("http://localhost/api"), {
      params: Promise.resolve({ address: "invalid" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.code).toBe("INVALID_ADDRESS");
    expect(payload.message).toBe("Invalid address format.");
    expect(mockedGetAlchemyPublicClient).not.toHaveBeenCalled();
    expect(mockedGetAlchemyTokenBalances).not.toHaveBeenCalled();
  });

  it("rejects an invalid scan mode before any token or RPC calls", async () => {
    const response = await GET(
      new Request("http://localhost/api?chainId=1&mode=everything"),
      { params: Promise.resolve({ address: owner }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.code).toBe("INVALID_APPROVAL_SCAN_MODE");
    expect(mockedGetAlchemyPublicClient).not.toHaveBeenCalled();
    expect(mockedGetAlchemyTokenBalances).not.toHaveBeenCalled();
    expect(mockedGetApprovalHistoryConfig).not.toHaveBeenCalled();
    expect(mockedScanApprovalHistory).not.toHaveBeenCalled();
    expect(getBlockNumber).not.toHaveBeenCalled();
    expect(getLogs).not.toHaveBeenCalled();
    expect(multicall).not.toHaveBeenCalled();
  });

  it("rejects an unauthenticated history scan before any token or RPC calls", async () => {
    const response = await GET(
      new Request("http://localhost/api?chainId=1&mode=history"),
      { params: Promise.resolve({ address: owner }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(401);
    expect(payload.code).toBe("UNAUTHORIZED");
    expect(mockedGetAlchemyPublicClient).not.toHaveBeenCalled();
    expect(mockedGetAlchemyTokenBalances).not.toHaveBeenCalled();
    expect(mockedGetApprovalHistoryConfig).not.toHaveBeenCalled();
    expect(mockedScanApprovalHistory).not.toHaveBeenCalled();
    expect(getBlockNumber).not.toHaveBeenCalled();
    expect(getLogs).not.toHaveBeenCalled();
    expect(multicall).not.toHaveBeenCalled();
  });

  it("rate limits authenticated history scans before additional provider work", async () => {
    const request = () =>
      GET(
        authenticatedHistoryRequest(
          "http://localhost/api?chainId=8453&mode=history",
        ),
        { params: Promise.resolve({ address: owner }) },
      );

    expect((await request()).status).toBe(200);
    expect((await request()).status).toBe(200);

    const response = await request();
    const payload = await response.json();

    expect(response.status).toBe(429);
    expect(payload.code).toBe("APPROVAL_HISTORY_RATE_LIMITED");
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(mockedGetAlchemyPublicClient).toHaveBeenCalledTimes(2);
    expect(mockedGetAlchemyTokenBalances).toHaveBeenCalledTimes(2);
    expect(getBlockNumber).toHaveBeenCalledTimes(2);
    expect(mockedScanApprovalHistory).not.toHaveBeenCalled();
    expect(multicall).not.toHaveBeenCalled();
  });

  it("fails closed before provider work when the shared rate limiter is unavailable", async () => {
    vi.spyOn(approvalHistoryAccess, "checkApprovalHistoryRateLimit")
      .mockResolvedValueOnce({ allowed: false, reason: "unavailable" });

    const response = await GET(
      authenticatedHistoryRequest(
        "http://localhost/api?chainId=8453&mode=history",
      ),
      { params: Promise.resolve({ address: owner }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(payload.code).toBe("APPROVAL_HISTORY_RATE_LIMIT_UNAVAILABLE");
    expect(mockedGetAlchemyPublicClient).not.toHaveBeenCalled();
    expect(mockedGetAlchemyTokenBalances).not.toHaveBeenCalled();
    expect(getBlockNumber).not.toHaveBeenCalled();
    expect(mockedScanApprovalHistory).not.toHaveBeenCalled();
    expect(multicall).not.toHaveBeenCalled();
  });

  it("preserves the known-spender L1 response and filters zero or failed allowances", async () => {
    process.env.APPROVAL_KNOWN_SPENDERS =
      `${customSpender}:Custom Safe`;
    mockedGetAlchemyTokenBalances.mockResolvedValueOnce([
      {
        contractAddress: tokenAddress,
        name: "Tether USD",
        symbol: "USDT",
        decimals: 6,
        tokenBalanceHex: "0x1",
        rawBalance: "1",
        formattedBalance: "0.000001",
        logo: null,
      },
    ]);
    multicall.mockImplementationOnce(async ({ contracts }) =>
      contracts.map((_: unknown, index: number) => {
        if (index === 0) {
          return { status: "success", result: uint256Max };
        }

        if (index === 1) {
          return { status: "success", result: BigInt(0) };
        }

        return { status: "failure", error: new Error("allowance reverted") };
      }),
    );

    const response = await GET(
      new Request("http://localhost/api?chainId=8453"),
      { params: Promise.resolve({ address: owner }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.scanMode).toBe("known");
    expect(payload).not.toHaveProperty("historyCoverage");
    expect(payload.source).toBe("alchemy_token_balances+known_spenders+allowance");
    expect(payload.coverageNotice).toBe(
      "MVP checks current allowances for tokens with non-zero balances against configured known spenders. It is not a full historical approval index.",
    );
    expect(payload.scannedTokens).toBe(1);
    expect(payload.checkedSpenders).toHaveLength(3);
    expect(payload.approvals).toHaveLength(1);
    expect(payload.approvals[0]).toMatchObject({
      tokenAddress,
      tokenSymbol: "USDT",
      spender: permit2,
      spenderLabel: "Uniswap Permit2",
      allowanceRaw: uint256Max.toString(),
      riskLevel: "unlimited",
    });
    expect(payload.summary).toEqual({
      total: 1,
      unlimited: 1,
      high: 0,
      normal: 0,
    });
    expect(multicall).toHaveBeenCalledWith(
      {
        contracts: [permit2, baseSwapRouter, customSpender].map((spender) =>
          expect.objectContaining({
            address: tokenAddress,
            functionName: "allowance",
            args: [owner, spender],
          }),
        ),
        allowFailure: true,
      },
    );
    expect(mockedGetAlchemyTokenBalances).toHaveBeenCalledWith({
      address: owner,
      chainId: 8453,
      maxTokens: 25,
    });
    expect(getBlockNumber).not.toHaveBeenCalled();
    expect(getLogs).not.toHaveBeenCalled();
    expect(mockedGetApprovalHistoryConfig).not.toHaveBeenCalled();
    expect(mockedScanApprovalHistory).not.toHaveBeenCalled();
    expect(payload.checkedSpenders).toEqual(
      [
        [permit2, "Uniswap Permit2"],
        [baseSwapRouter, "Uniswap V3 SwapRouter02"],
        [customSpender, "Custom Safe"],
      ].map(([address, label]) => ({ address, label })),
    );
  });

  it("discovers bounded history spenders and reports complete range coverage", async () => {
    mockedGetApprovalHistoryConfig.mockReturnValueOnce({
      lookbackBlocks: 100,
      initialChunkBlocks: 20,
      minChunkBlocks: 5,
      maxChunkBlocks: 40,
      confirmations: 12,
      maxRetries: 2,
      maxTokens: 1,
      tokenConcurrency: 1,
      maxSpendersPerToken: 50,
      allowanceBatchSize: 100,
    });
    mockedGetAlchemyTokenBalances.mockResolvedValueOnce([
      {
        contractAddress: tokenAddress,
        name: "Tether USD",
        symbol: "USDT",
        decimals: 6,
        tokenBalanceHex: "0x1",
        rawBalance: "1",
        formattedBalance: "0.000001",
        logo: null,
      },
    ]);
    getBlockNumber.mockResolvedValueOnce(BigInt(200));
    mockedScanApprovalHistory.mockResolvedValueOnce({
      spenders: [permit2.toLowerCase() as `0x${string}`, discoveredSpender],
      spendersTruncated: false,
      status: "complete",
      requestedFromBlock: BigInt(89),
      requestedToBlock: BigInt(188),
      completedThroughBlock: BigInt(188),
      chunkCount: 3,
      logCount: 2,
      retryCount: 0,
      error: null,
    });
    multicall.mockImplementationOnce(async ({ contracts }) =>
      contracts.map((contract: { args: readonly [string, string] }) => ({
        status: "success",
        result:
          contract.args[1].toLowerCase() === discoveredSpender.toLowerCase() ||
          contract.args[1].toLowerCase() === permit2.toLowerCase()
            ? BigInt(5_000_000)
            : BigInt(0),
      })),
    );

    const response = await GET(
      authenticatedHistoryRequest(
        "http://localhost/api?chainId=8453&mode=history",
      ),
      { params: Promise.resolve({ address: owner }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(getBlockNumber).toHaveBeenCalledTimes(1);
    expect(mockedScanApprovalHistory).toHaveBeenCalledWith(
      publicClient,
      tokenAddress,
      owner,
      BigInt(89),
      BigInt(188),
      {
        initialChunkBlocks: 20,
        minChunkBlocks: 5,
        maxChunkBlocks: 40,
        maxRetries: 2,
        maxSpenders: 50,
      },
    );
    expect(payload.scanMode).toBe("history");
    expect(payload.source).toBe(
      "alchemy_token_balances+approval_logs+known_spenders+allowance",
    );
    expect(payload.coverageNotice).toContain("current non-zero balance tokens");
    expect(payload.coverageNotice).toContain("bounded Approval logs");
    expect(payload.coverageNotice).not.toMatch(/full|wallet-wide/i);
    expect(payload.approvals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          tokenAddress,
          spender: permit2,
          spenderLabel: "Uniswap Permit2",
          allowanceRaw: "5000000",
        }),
        expect.objectContaining({
          tokenAddress,
          spender: discoveredSpender,
          spenderLabel: "Unknown spender",
          allowanceRaw: "5000000",
        }),
      ]),
    );
    expect(payload.historyCoverage).toEqual({
      status: "complete",
      requestedRange: { fromBlock: "89", toBlock: "188" },
      safeHead: "188",
      completedThroughBlock: "188",
      scannedTokenCount: 1,
      cappedTokenCount: 0,
      discoveredTokenSpenderPairCount: 2,
      discoveredCandidateCount: 1,
      queriedDiscoveredCandidateCount: 1,
      spendersTruncated: false,
      completedTokenCount: 1,
      partialTokenCount: 0,
      tokens: [
        {
          tokenAddress,
          status: "complete",
          candidateTruncated: false,
          discoveredCandidateCount: 1,
          queriedDiscoveredCandidateCount: 1,
          spendersTruncated: false,
          requestedRange: { fromBlock: "89", toBlock: "188" },
          completedThroughBlock: "188",
          discoveredSpenderCount: 2,
          error: null,
        },
      ],
    });
    expect(
      multicall.mock.calls[0]?.[0].contracts.filter(
        (contract: { args: readonly [string, string] }) =>
          contract.args[1].toLowerCase() === permit2.toLowerCase(),
      ),
    ).toHaveLength(1);
  });

  it("returns complete bounded history metadata without log or multicall work for an empty token list", async () => {
    mockedGetApprovalHistoryConfig.mockReturnValueOnce({
      lookbackBlocks: 100,
      initialChunkBlocks: 20,
      minChunkBlocks: 5,
      maxChunkBlocks: 40,
      confirmations: 10,
      maxRetries: 2,
      maxTokens: 1,
      tokenConcurrency: 1,
      maxSpendersPerToken: 50,
      allowanceBatchSize: 100,
    });
    getBlockNumber.mockResolvedValueOnce(BigInt(500));

    const response = await GET(
      authenticatedHistoryRequest(
        "http://localhost/api?chainId=8453&mode=history",
      ),
      { params: Promise.resolve({ address: owner }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(getBlockNumber).toHaveBeenCalledTimes(1);
    expect(mockedScanApprovalHistory).not.toHaveBeenCalled();
    expect(getLogs).not.toHaveBeenCalled();
    expect(multicall).not.toHaveBeenCalled();
    expect(payload.historyCoverage).toEqual({
      status: "complete",
      requestedRange: { fromBlock: "391", toBlock: "490" },
      safeHead: "490",
      completedThroughBlock: null,
      scannedTokenCount: 0,
      cappedTokenCount: 0,
      discoveredTokenSpenderPairCount: 0,
      discoveredCandidateCount: 0,
      queriedDiscoveredCandidateCount: 0,
      spendersTruncated: false,
      completedTokenCount: 0,
      partialTokenCount: 0,
      tokens: [],
    });
  });

  it("clamps the history safe head and requested start to zero when confirmations exceed the current block", async () => {
    mockedGetApprovalHistoryConfig.mockReturnValueOnce({
      lookbackBlocks: 100,
      initialChunkBlocks: 20,
      minChunkBlocks: 5,
      maxChunkBlocks: 40,
      confirmations: 12,
      maxRetries: 2,
      maxTokens: 1,
      tokenConcurrency: 1,
      maxSpendersPerToken: 50,
      allowanceBatchSize: 100,
    });
    mockedGetAlchemyTokenBalances.mockResolvedValueOnce([
      {
        contractAddress: tokenAddress,
        name: "Tether USD",
        symbol: "USDT",
        decimals: 6,
        tokenBalanceHex: "0x1",
        rawBalance: "1",
        formattedBalance: "0.000001",
        logo: null,
      },
    ]);
    getBlockNumber.mockResolvedValueOnce(BigInt(5));
    mockedScanApprovalHistory.mockResolvedValueOnce({
      spenders: [],
      spendersTruncated: false,
      status: "complete",
      requestedFromBlock: BigInt(0),
      requestedToBlock: BigInt(0),
      completedThroughBlock: BigInt(0),
      chunkCount: 1,
      logCount: 0,
      retryCount: 0,
      error: null,
    });

    const response = await GET(
      authenticatedHistoryRequest(
        "http://localhost/api?chainId=8453&mode=history",
      ),
      { params: Promise.resolve({ address: owner }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(mockedScanApprovalHistory).toHaveBeenCalledWith(
      publicClient,
      tokenAddress,
      owner,
      BigInt(0),
      BigInt(0),
      expect.any(Object),
    );
    expect(payload.historyCoverage.safeHead).toBe("0");
    expect(payload.historyCoverage.requestedRange).toEqual({
      fromBlock: "0",
      toBlock: "0",
    });
  });

  it("retains known and already discovered current allowances when history coverage is partial", async () => {
    mockedGetApprovalHistoryConfig.mockReturnValueOnce({
      lookbackBlocks: 100,
      initialChunkBlocks: 20,
      minChunkBlocks: 5,
      maxChunkBlocks: 40,
      confirmations: 0,
      maxRetries: 2,
      maxTokens: 1,
      tokenConcurrency: 1,
      maxSpendersPerToken: 50,
      allowanceBatchSize: 100,
    });
    mockedGetAlchemyTokenBalances.mockResolvedValueOnce([
      {
        contractAddress: tokenAddress,
        name: "Tether USD",
        symbol: "USDT",
        decimals: 6,
        tokenBalanceHex: "0x1",
        rawBalance: "1",
        formattedBalance: "0.000001",
        logo: null,
      },
    ]);
    getBlockNumber.mockResolvedValueOnce(BigInt(200));
    mockedScanApprovalHistory.mockResolvedValueOnce({
      spenders: [discoveredSpender],
      spendersTruncated: false,
      status: "partial",
      requestedFromBlock: BigInt(101),
      requestedToBlock: BigInt(200),
      completedThroughBlock: BigInt(149),
      chunkCount: 2,
      logCount: 1,
      retryCount: 3,
      error: {
        code: "APPROVAL_HISTORY_PROVIDER_ERROR",
        message: "Approval history provider request failed.",
        failedFromBlock: BigInt(150),
        failedToBlock: BigInt(169),
        attempts: 3,
      },
    });
    multicall.mockImplementationOnce(async ({ contracts }) =>
      contracts.map((contract: { args: readonly [string, string] }) => ({
        status: "success",
        result:
          contract.args[1].toLowerCase() === permit2.toLowerCase() ||
          contract.args[1].toLowerCase() === discoveredSpender.toLowerCase()
            ? BigInt(1)
            : BigInt(0),
      })),
    );

    const response = await GET(
      authenticatedHistoryRequest(
        "http://localhost/api?chainId=8453&mode=history",
      ),
      { params: Promise.resolve({ address: owner }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.approvals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          spender: permit2,
          spenderLabel: "Uniswap Permit2",
        }),
        expect.objectContaining({
          spender: discoveredSpender,
          spenderLabel: "Unknown spender",
        }),
      ]),
    );
    expect(payload.historyCoverage.status).toBe("partial");
    expect(payload.historyCoverage.completedTokenCount).toBe(0);
    expect(payload.historyCoverage.partialTokenCount).toBe(1);
    expect(payload.historyCoverage.completedThroughBlock).toBe("149");
    expect(payload.historyCoverage.tokens[0]).toEqual({
      tokenAddress,
      status: "partial",
      candidateTruncated: false,
      discoveredCandidateCount: 1,
      queriedDiscoveredCandidateCount: 1,
      spendersTruncated: false,
      requestedRange: { fromBlock: "101", toBlock: "200" },
      completedThroughBlock: "149",
      discoveredSpenderCount: 1,
      error: {
        code: "APPROVAL_HISTORY_PROVIDER_ERROR",
        message: "Approval history provider request failed.",
        failedFromBlock: "150",
        failedToBlock: "169",
        attempts: 3,
      },
    });
    expect(payload.historyCoverage.tokens[0].error).not.toHaveProperty("stack");
  });

  it("caps history token scans while retaining known-spender allowances for tokens beyond the cap", async () => {
    mockedGetApprovalHistoryConfig.mockReturnValueOnce({
      lookbackBlocks: 100,
      initialChunkBlocks: 20,
      minChunkBlocks: 5,
      maxChunkBlocks: 40,
      confirmations: 0,
      maxRetries: 2,
      maxTokens: 1,
      tokenConcurrency: 1,
      maxSpendersPerToken: 50,
      allowanceBatchSize: 100,
    });
    mockedGetAlchemyTokenBalances.mockResolvedValueOnce([
      {
        contractAddress: tokenAddress,
        name: "Tether USD",
        symbol: "USDT",
        decimals: 6,
        tokenBalanceHex: "0x1",
        rawBalance: "1",
        formattedBalance: "0.000001",
        logo: null,
      },
      {
        contractAddress: secondTokenAddress,
        name: "Wrapped Ether",
        symbol: "WETH",
        decimals: 18,
        tokenBalanceHex: "0x1",
        rawBalance: "1",
        formattedBalance: "0.000000000000000001",
        logo: null,
      },
    ]);
    getBlockNumber.mockResolvedValueOnce(BigInt(200));
    mockedScanApprovalHistory.mockResolvedValueOnce({
      spenders: [],
      spendersTruncated: false,
      status: "complete",
      requestedFromBlock: BigInt(101),
      requestedToBlock: BigInt(200),
      completedThroughBlock: BigInt(200),
      chunkCount: 1,
      logCount: 0,
      retryCount: 0,
      error: null,
    });
    multicall.mockImplementationOnce(async ({ contracts }) =>
      contracts.map(
        (contract: {
          address: string;
          args: readonly [string, string];
        }) => ({
          status: "success",
          result:
            contract.address.toLowerCase() ===
              secondTokenAddress.toLowerCase() &&
            contract.args[1].toLowerCase() === permit2.toLowerCase()
              ? BigInt(1)
              : BigInt(0),
        }),
      ),
    );

    const response = await GET(
      authenticatedHistoryRequest(
        "http://localhost/api?chainId=8453&mode=history",
      ),
      { params: Promise.resolve({ address: owner }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(mockedScanApprovalHistory).toHaveBeenCalledTimes(1);
    expect(mockedScanApprovalHistory.mock.calls[0]?.[1]).toBe(tokenAddress);
    expect(payload.historyCoverage.scannedTokenCount).toBe(1);
    expect(payload.historyCoverage.cappedTokenCount).toBe(1);
    expect(payload.historyCoverage.status).toBe("partial");
    expect(payload.approvals).toEqual([
      expect.objectContaining({
        tokenAddress: secondTokenAddress,
        spender: permit2,
        spenderLabel: "Uniswap Permit2",
      }),
    ]);
  });

  it("never exceeds the configured token history scan concurrency", async () => {
    const tokenAddresses = [
      tokenAddress,
      secondTokenAddress,
      "0x0000000000000000000000000000000000000001",
      "0x0000000000000000000000000000000000000002",
      "0x0000000000000000000000000000000000000003",
    ] as const;
    mockedGetApprovalHistoryConfig.mockReturnValueOnce({
      lookbackBlocks: 100,
      initialChunkBlocks: 20,
      minChunkBlocks: 5,
      maxChunkBlocks: 40,
      confirmations: 0,
      maxRetries: 2,
      maxTokens: tokenAddresses.length,
      tokenConcurrency: 2,
      maxSpendersPerToken: 50,
      allowanceBatchSize: 100,
    });
    mockedGetAlchemyTokenBalances.mockResolvedValueOnce(
      tokenAddresses.map((contractAddress, index) => ({
        contractAddress,
        name: `Token ${index}`,
        symbol: `T${index}`,
        decimals: 18,
        tokenBalanceHex: "0x1",
        rawBalance: "1",
        formattedBalance: "0.000000000000000001",
        logo: null,
      })),
    );
    getBlockNumber.mockResolvedValueOnce(BigInt(200));
    let releaseFirstBatch: (() => void) | undefined;
    const firstBatchGate = new Promise<void>((resolve) => {
      releaseFirstBatch = resolve;
    });
    let inFlight = 0;
    let maxInFlight = 0;

    mockedScanApprovalHistory.mockImplementation(
      async (_client, _token, _owner, fromBlock, toBlock) => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);

        if (mockedScanApprovalHistory.mock.calls.length <= 2) {
          await firstBatchGate;
        }

        inFlight -= 1;
        return {
          spenders: [],
          spendersTruncated: false,
          status: "complete",
          requestedFromBlock: fromBlock,
          requestedToBlock: toBlock,
          completedThroughBlock: toBlock,
          chunkCount: 1,
          logCount: 0,
          retryCount: 0,
          error: null,
        };
      },
    );

    const responsePromise = GET(
      authenticatedHistoryRequest(
        "http://localhost/api?chainId=8453&mode=history",
      ),
      { params: Promise.resolve({ address: owner }) },
    );

    await vi.waitFor(() => {
      expect(mockedScanApprovalHistory).toHaveBeenCalledTimes(2);
    });
    expect(maxInFlight).toBe(2);
    releaseFirstBatch?.();

    const response = await responsePromise;
    expect(response.status).toBe(200);
    expect(mockedScanApprovalHistory).toHaveBeenCalledTimes(
      tokenAddresses.length,
    );
    expect(maxInFlight).toBeLessThanOrEqual(2);
  });

  it("bounds high-cardinality discovered candidates and batches history allowance calls", async () => {
    const candidateSpenders = [
      "0x0000000000000000000000000000000000000011",
      "0x0000000000000000000000000000000000000012",
      "0x0000000000000000000000000000000000000013",
      "0x0000000000000000000000000000000000000014",
    ] as const;
    mockedGetApprovalHistoryConfig.mockReturnValueOnce({
      lookbackBlocks: 100,
      initialChunkBlocks: 20,
      minChunkBlocks: 5,
      maxChunkBlocks: 40,
      confirmations: 0,
      maxRetries: 2,
      maxTokens: 1,
      tokenConcurrency: 1,
      maxSpendersPerToken: 2,
      allowanceBatchSize: 3,
    });
    mockedGetAlchemyTokenBalances.mockResolvedValueOnce([
      {
        contractAddress: tokenAddress,
        name: "Tether USD",
        symbol: "USDT",
        decimals: 6,
        tokenBalanceHex: "0x1",
        rawBalance: "1",
        formattedBalance: "0.000001",
        logo: null,
      },
    ]);
    getBlockNumber.mockResolvedValueOnce(BigInt(200));
    mockedScanApprovalHistory.mockResolvedValueOnce({
      spenders: [
        candidateSpenders[0],
        candidateSpenders[1],
      ],
      spendersTruncated: true,
      status: "complete",
      requestedFromBlock: BigInt(101),
      requestedToBlock: BigInt(200),
      completedThroughBlock: BigInt(200),
      chunkCount: 1,
      logCount: 5,
      retryCount: 0,
      error: null,
    });
    multicall.mockImplementation(async ({ contracts }) =>
      contracts.map(() => ({ status: "success", result: BigInt(0) })),
    );

    const response = await GET(
      authenticatedHistoryRequest(
        "http://localhost/api?chainId=8453&mode=history",
      ),
      { params: Promise.resolve({ address: owner }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(mockedScanApprovalHistory).toHaveBeenCalledWith(
      publicClient,
      tokenAddress,
      owner,
      BigInt(101),
      BigInt(200),
      expect.objectContaining({ maxSpenders: 2 }),
    );
    expect(multicall).toHaveBeenCalledTimes(2);
    expect(multicall.mock.calls.map(([input]) => input.contracts.length)).toEqual([
      3, 1,
    ]);
    const queriedSpenders = multicall.mock.calls.flatMap(([input]) =>
      input.contracts.map(
        (contract: { args: readonly [string, string] }) => contract.args[1],
      ),
    );
    expect(queriedSpenders).toEqual([
      permit2,
      baseSwapRouter,
      candidateSpenders[0],
      candidateSpenders[1],
    ]);
    expect(payload.historyCoverage).toMatchObject({
      status: "partial",
      discoveredCandidateCount: 2,
      queriedDiscoveredCandidateCount: 2,
      spendersTruncated: true,
    });
    expect(payload.historyCoverage.tokens[0]).toMatchObject({
      candidateTruncated: true,
      discoveredCandidateCount: 2,
      queriedDiscoveredCandidateCount: 2,
      spendersTruncated: true,
    });
  });

  it("returns the committed missing-RPC response contract", async () => {
    mockedGetAlchemyPublicClient.mockImplementationOnce(() => {
      throw new Error(
        "ALCHEMY_MAINNET_RPC_URL, NEXT_PUBLIC_MAINNET_RPC_URL, or ALCHEMY_API_KEY is required for token balance and allowance scans.",
      );
    });

    const response = await GET(
      new Request("http://localhost/api?chainId=1"),
      { params: Promise.resolve({ address: owner }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(payload.code).toBe("ALCHEMY_RPC_NOT_CONFIGURED");
    expect(payload.message).toBe(
      "Alchemy RPC is required for approval risk checks.",
    );
  });

  it("returns the committed unsupported-chain response contract", async () => {
    const response = await GET(
      new Request("http://localhost/api?chainId=999999"),
      { params: Promise.resolve({ address: owner }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.code).toBe("UNSUPPORTED_CHAIN");
    expect(payload.message).toBe(
      "Approval checks are not enabled for this chain.",
    );
    expect(mockedGetAlchemyTokenBalances).not.toHaveBeenCalled();
  });

  it("returns the committed provider-failure response contract", async () => {
    mockedGetAlchemyTokenBalances.mockRejectedValueOnce(
      new Error("provider unavailable"),
    );

    const response = await GET(
      new Request("http://localhost/api?chainId=1"),
      { params: Promise.resolve({ address: owner }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(502);
    expect(payload.code).toBe("APPROVAL_CHECK_FAILED");
    expect(payload.message).toBe("Failed to check token allowances.");
  });

  it("does not write provider credentials from errors to server logs", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    mockedGetAlchemyTokenBalances.mockRejectedValueOnce(
      new Error("request failed at https://eth.example/v2/SECRET"),
    );

    const response = await GET(
      new Request("http://localhost/api?chainId=1"),
      { params: Promise.resolve({ address: owner }) },
    );

    expect(response.status).toBe(502);
    expect(consoleError).toHaveBeenCalled();
    expect(JSON.stringify(consoleError.mock.calls)).not.toContain("SECRET");
    expect(JSON.stringify(consoleError.mock.calls)).not.toContain("/v2/");
    consoleError.mockRestore();
  });
});
