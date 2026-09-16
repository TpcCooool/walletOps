import { describe, expect, it, vi } from "vitest";
import { getAddress } from "viem";
import {
  getApprovalHistoryConfig,
  scanApprovalHistory,
} from "@/lib/approval-history-scanner";

const token = getAddress("0x0000000000000000000000000000000000000001");
const owner = getAddress("0x0000000000000000000000000000000000000002");

describe("approval history scanner", () => {
  it("scans a successful range with contiguous inclusive chunks", async () => {
    const getLogs = vi.fn().mockResolvedValue([]);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(100),
      BigInt(110),
      {
        initialChunkBlocks: 4,
        minChunkBlocks: 2,
        maxChunkBlocks: 4,
      },
    );

    expect(
      getLogs.mock.calls.map(([request]) => [
        request.fromBlock,
        request.toBlock,
      ]),
    ).toEqual([
      [BigInt(100), BigInt(103)],
      [BigInt(104), BigInt(107)],
      [BigInt(108), BigInt(110)],
    ]);
    expect(getLogs.mock.calls[0]?.[0]).toMatchObject({
      address: token,
      args: { owner },
      event: { name: "Approval" },
    });
    expect(result).toEqual({
      spenders: [],
      spendersTruncated: false,
      status: "complete",
      requestedFromBlock: BigInt(100),
      requestedToBlock: BigInt(110),
      completedThroughBlock: BigInt(110),
      chunkCount: 3,
      logCount: 0,
      retryCount: 0,
      error: null,
    });
  });

  it("shrinks a failed chunk and retries from the same cursor", async () => {
    const getLogs = vi
      .fn()
      .mockRejectedValueOnce(new Error("block range is too wide"))
      .mockResolvedValue([]);
    const sleep = vi.fn().mockResolvedValue(undefined);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(10),
      BigInt(20),
      {
        initialChunkBlocks: 8,
        minChunkBlocks: 2,
        maxChunkBlocks: 8,
        sleep,
        random: () => 0.5,
      },
    );

    expect(
      getLogs.mock.calls.slice(0, 2).map(([request]) => [
        request.fromBlock,
        request.toBlock,
      ]),
    ).toEqual([
      [BigInt(10), BigInt(17)],
      [BigInt(10), BigInt(13)],
    ]);
    expect(result.status).toBe("complete");
    expect(result.retryCount).toBe(1);
    expect(sleep).toHaveBeenCalledOnce();
  });

  it("grows successful chunks without exceeding the configured maximum", async () => {
    const getLogs = vi.fn().mockResolvedValue([]);

    await scanApprovalHistory({ getLogs }, token, owner, BigInt(1), BigInt(17), {
      initialChunkBlocks: 2,
      minChunkBlocks: 2,
      maxChunkBlocks: 5,
    });

    expect(
      getLogs.mock.calls.map(([request]) => [
        request.fromBlock,
        request.toBlock,
      ]),
    ).toEqual([
      [BigInt(1), BigInt(2)],
      [BigInt(3), BigInt(4)],
      [BigInt(5), BigInt(8)],
      [BigInt(9), BigInt(12)],
      [BigInt(13), BigInt(17)],
    ]);
  });

  it("requires two stable successes before retrying a larger window", async () => {
    const getLogs = vi.fn().mockImplementation(
      async (request: { fromBlock: bigint; toBlock: bigint }) => {
        const blockCount = request.toBlock - request.fromBlock + BigInt(1);
        if (blockCount > BigInt(4)) {
          throw new Error("provider ceiling is four blocks");
        }
        return [];
      },
    );
    const sleep = vi.fn().mockResolvedValue(undefined);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(100),
      {
        initialChunkBlocks: 4,
        minChunkBlocks: 2,
        maxChunkBlocks: 8,
        sleep,
        random: () => 0.5,
      },
    );

    expect(result.status).toBe("complete");
    expect(
      getLogs.mock.calls.slice(0, 6).map(([request]) => [
        request.fromBlock,
        request.toBlock,
      ]),
    ).toEqual([
      [BigInt(1), BigInt(4)],
      [BigInt(5), BigInt(8)],
      [BigInt(9), BigInt(16)],
      [BigInt(9), BigInt(12)],
      [BigInt(13), BigInt(16)],
      [BigInt(17), BigInt(22)],
    ]);
    const attemptedSizes = getLogs.mock.calls.map(([request]) => {
      const typedRequest = request as {
        fromBlock: bigint;
        toBlock: bigint;
      };
      return typedRequest.toBlock - typedRequest.fromBlock + BigInt(1);
    });
    expect(attemptedSizes.filter((size) => size === BigInt(8))).toHaveLength(
      1,
    );
  });

  it("binary-probes between proven success and the failed upper bound", async () => {
    const providerCeiling = BigInt(600_000);
    const failedSizes: bigint[] = [];
    const getLogs = vi.fn().mockImplementation(
      async (request: { fromBlock: bigint; toBlock: bigint }) => {
        const blockCount = request.toBlock - request.fromBlock + BigInt(1);
        if (blockCount > providerCeiling) {
          failedSizes.push(blockCount);
          throw new Error("provider range ceiling");
        }
        return [];
      },
    );
    const sleep = vi.fn().mockResolvedValue(undefined);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(50_000_000),
      {
        initialChunkBlocks: 1_000_000,
        minChunkBlocks: 1,
        maxChunkBlocks: 1_000_000,
        sleep,
        random: () => 0.5,
      },
    );

    expect(result.status).toBe("complete");
    expect(failedSizes.slice(0, 3)).toEqual([
      BigInt(1_000_000),
      BigInt(750_000),
      BigInt(625_000),
    ]);
    expect(failedSizes.length).toBeLessThan(24);
    expect(
      failedSizes.some(
        (size, index) =>
          index > 0 && failedSizes[index - 1] - size === BigInt(1),
      ),
    ).toBe(false);
  });

  it("returns partial coverage after bounded retries at the minimum chunk", async () => {
    const getLogs = vi.fn().mockRejectedValue(new Error("rate limited"));
    const sleep = vi.fn().mockResolvedValue(undefined);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(10),
      BigInt(13),
      {
        initialChunkBlocks: 4,
        minChunkBlocks: 2,
        maxChunkBlocks: 4,
        maxRetries: 2,
        sleep,
        random: () => 0.5,
      },
    );

    expect(
      getLogs.mock.calls.map(([request]) => [
        request.fromBlock,
        request.toBlock,
      ]),
    ).toEqual([
      [BigInt(10), BigInt(13)],
      [BigInt(10), BigInt(11)],
      [BigInt(10), BigInt(11)],
      [BigInt(10), BigInt(11)],
    ]);
    expect(result).toEqual({
      spenders: [],
      spendersTruncated: false,
      status: "partial",
      requestedFromBlock: BigInt(10),
      requestedToBlock: BigInt(13),
      completedThroughBlock: null,
      chunkCount: 0,
      logCount: 0,
      retryCount: 3,
      error: {
        code: "APPROVAL_HISTORY_PROVIDER_ERROR",
        message: "Approval history provider request failed.",
        failedFromBlock: BigInt(10),
        failedToBlock: BigInt(11),
        attempts: 3,
      },
    });
    expect(sleep).toHaveBeenCalledTimes(3);
  });

  it("deduplicates a spender case-insensitively across separate chunks", async () => {
    const spenderA = getAddress(
      "0x000000000000000000000000000000000000beef",
    );
    const spenderB = getAddress(
      "0x000000000000000000000000000000000000cafe",
    );
    const getLogs = vi
      .fn()
      .mockResolvedValueOnce([
        { args: { owner, spender: spenderA.toLowerCase() } },
      ])
      .mockResolvedValueOnce([
        { args: { owner, spender: spenderA } },
        { args: { owner, spender: spenderB } },
      ]);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(2),
      {
        initialChunkBlocks: 1,
        minChunkBlocks: 1,
        maxChunkBlocks: 1,
      },
    );

    expect(result.spenders).toEqual([spenderA, spenderB]);
    expect(result.logCount).toBe(3);
    expect(
      getLogs.mock.calls.map(([request]) => [
        request.fromBlock,
        request.toBlock,
      ]),
    ).toEqual([
      [BigInt(1), BigInt(1)],
      [BigInt(2), BigInt(2)],
    ]);
  });

  it("bounds retained unique spenders while continuing range coverage", async () => {
    const spenders = Array.from({ length: 250 }, (_, index) =>
      getAddress(`0x${(index + 10_000).toString(16).padStart(40, "0")}`),
    );
    const getLogs = vi.fn().mockResolvedValue([
      ...spenders.map((spender) => ({ args: { owner, spender } })),
      { args: { owner, spender: spenders[0].toLowerCase() } },
    ]);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(1),
      {
        initialChunkBlocks: 1,
        minChunkBlocks: 1,
        maxChunkBlocks: 1,
        maxSpenders: 50,
      },
    );

    expect(result.status).toBe("complete");
    expect(result.spenders).toEqual(spenders.slice(0, 50));
    expect(result.spendersTruncated).toBe(true);
    expect(result.logCount).toBe(251);
  });

  it("preserves completed coverage and logs when a later chunk fails", async () => {
    const priorSpender = getAddress(
      "0x000000000000000000000000000000000000beef",
    );
    const getLogs = vi
      .fn()
      .mockResolvedValueOnce([
        { args: { owner, spender: priorSpender.toLowerCase() } },
      ])
      .mockRejectedValue(new Error("later provider failure"));
    const sleep = vi.fn().mockResolvedValue(undefined);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(4),
      {
        initialChunkBlocks: 2,
        minChunkBlocks: 2,
        maxChunkBlocks: 2,
        maxRetries: 1,
        sleep,
        random: () => 0.5,
      },
    );

    expect(
      getLogs.mock.calls.map(([request]) => [
        request.fromBlock,
        request.toBlock,
      ]),
    ).toEqual([
      [BigInt(1), BigInt(2)],
      [BigInt(3), BigInt(4)],
      [BigInt(3), BigInt(4)],
    ]);
    expect(result).toEqual({
      spenders: [priorSpender],
      spendersTruncated: false,
      status: "partial",
      requestedFromBlock: BigInt(1),
      requestedToBlock: BigInt(4),
      completedThroughBlock: BigInt(2),
      chunkCount: 1,
      logCount: 1,
      retryCount: 1,
      error: {
        code: "APPROVAL_HISTORY_PROVIDER_ERROR",
        message: "Approval history provider request failed.",
        failedFromBlock: BigInt(3),
        failedToBlock: BigInt(4),
        attempts: 2,
      },
    });
  });

  it("ignores logs with missing or malformed spender args", async () => {
    const validSpender = getAddress(
      "0x000000000000000000000000000000000000dead",
    );
    const getLogs = vi.fn().mockResolvedValue([
      {},
      { args: undefined },
      { args: {} },
      { args: { spender: "not-an-address" } },
      { args: { spender: validSpender } },
    ]);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(1),
      {
        initialChunkBlocks: 1,
        minChunkBlocks: 1,
        maxChunkBlocks: 1,
      },
    );

    expect(result.spenders).toEqual([validSpender]);
    expect(result.logCount).toBe(5);
  });

  it("uses bounded exponential backoff with injectable jitter", async () => {
    const getLogs = vi
      .fn()
      .mockRejectedValueOnce(new Error("too wide"))
      .mockRejectedValueOnce(new Error("busy"))
      .mockRejectedValueOnce(new Error("still busy"))
      .mockResolvedValue([]);
    const sleep = vi.fn().mockResolvedValue(undefined);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(4),
      {
        initialChunkBlocks: 4,
        minChunkBlocks: 2,
        maxChunkBlocks: 4,
        maxRetries: 2,
        baseRetryDelayMs: 100,
        maxRetryDelayMs: 350,
        sleep,
        random: () => 0.5,
      },
    );

    expect(result.status).toBe("complete");
    expect(sleep.mock.calls.map(([delay]) => delay)).toEqual([100, 200, 350]);
  });

  it("restarts retry backoff at the base after a successful chunk", async () => {
    const getLogs = vi
      .fn()
      .mockRejectedValueOnce(new Error("first transient failure"))
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error("later transient failure"))
      .mockResolvedValue([]);
    const sleep = vi.fn().mockResolvedValue(undefined);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(4),
      {
        initialChunkBlocks: 2,
        minChunkBlocks: 2,
        maxChunkBlocks: 2,
        maxRetries: 2,
        baseRetryDelayMs: 100,
        maxRetryDelayMs: 1_000,
        sleep,
        random: () => 0.5,
      },
    );

    expect(result.status).toBe("complete");
    expect(result.retryCount).toBe(2);
    expect(sleep.mock.calls.map(([delay]) => delay)).toEqual([100, 100]);
  });

  it("does not cap Retry-After at the exponential backoff ceiling", async () => {
    const getLogs = vi
      .fn()
      .mockRejectedValueOnce({
        message: "rate limited",
        response: { headers: { "retry-after": "60" } },
      })
      .mockResolvedValue([]);
    const sleep = vi.fn().mockResolvedValue(undefined);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(4),
      {
        initialChunkBlocks: 4,
        minChunkBlocks: 2,
        maxChunkBlocks: 4,
        baseRetryDelayMs: 100,
        maxRetryDelayMs: 5_000,
        sleep,
        random: () => 0.5,
      },
    );

    expect(result.status).toBe("complete");
    expect(sleep).toHaveBeenCalledWith(60_000);
  });

  it("reads Retry-After from plain-object headers case-insensitively", async () => {
    const getLogs = vi
      .fn()
      .mockRejectedValueOnce({
        response: { headers: { "Retry-After": "2" } },
      })
      .mockResolvedValue([]);
    const sleep = vi.fn().mockResolvedValue(undefined);

    await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(4),
      {
        initialChunkBlocks: 4,
        minChunkBlocks: 2,
        maxChunkBlocks: 4,
        baseRetryDelayMs: 100,
        maxRetryDelayMs: 5_000,
        sleep,
        random: () => 0.5,
      },
    );

    expect(sleep).toHaveBeenCalledWith(2_000);
  });

  it.each([
    { label: "huge string", value: "1e309" },
    { label: "overflowing number", value: Number.MAX_VALUE },
  ])(
    "returns partial without sleeping for an unsafe Retry-After $label",
    async ({ value }) => {
      const getLogs = vi
        .fn()
        .mockRejectedValueOnce({
          response: { headers: { "retry-after": value } },
        })
        .mockResolvedValue([]);
      const sleep = vi.fn().mockResolvedValue(undefined);

      const result = await scanApprovalHistory(
        { getLogs },
        token,
        owner,
        BigInt(1),
        BigInt(4),
        {
          initialChunkBlocks: 4,
          minChunkBlocks: 2,
          maxChunkBlocks: 4,
          maxRetryAfterMs: 60_000,
          sleep,
          random: () => 0.5,
        },
      );

      expect(getLogs).toHaveBeenCalledOnce();
      expect(sleep).not.toHaveBeenCalled();
      expect(result).toEqual({
        spenders: [],
        spendersTruncated: false,
        status: "partial",
        requestedFromBlock: BigInt(1),
        requestedToBlock: BigInt(4),
        completedThroughBlock: null,
        chunkCount: 0,
        logCount: 0,
        retryCount: 0,
        error: {
          code: "APPROVAL_HISTORY_PROVIDER_ERROR",
          message: "Approval history provider request failed.",
          failedFromBlock: BigInt(1),
          failedToBlock: BigInt(4),
          attempts: 1,
        },
      });
    },
  );

  it("normalizes invalid direct chunk options and still terminates", async () => {
    const getLogs = vi.fn().mockResolvedValue([]);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(3),
      {
        initialChunkBlocks: 0,
        minChunkBlocks: -1,
        maxChunkBlocks: Number.NaN,
        maxRetries: Number.POSITIVE_INFINITY,
        baseRetryDelayMs: Number.NaN,
        maxRetryDelayMs: Number.POSITIVE_INFINITY,
      },
    );

    expect(getLogs).toHaveBeenCalledOnce();
    expect(getLogs.mock.calls[0]?.[0]).toMatchObject({
      fromBlock: BigInt(1),
      toBlock: BigInt(3),
    });
    expect(result.status).toBe("complete");
    expect(result.completedThroughBlock).toBe(BigInt(3));
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "falls back from a non-positive or unsafe direct chunk size: %s",
    async (invalidChunkSize) => {
      const getLogs = vi.fn().mockResolvedValue([]);

      const result = await scanApprovalHistory(
        { getLogs },
        token,
        owner,
        BigInt(1),
        BigInt(1),
        {
          initialChunkBlocks: invalidChunkSize,
          minChunkBlocks: invalidChunkSize,
          maxChunkBlocks: invalidChunkSize,
        },
      );

      expect(getLogs).toHaveBeenCalledOnce();
      expect(getLogs.mock.calls[0]?.[0]).toMatchObject({
        fromBlock: BigInt(1),
        toBlock: BigInt(1),
      });
      expect(result.status).toBe("complete");
    },
  );

  it("bounds direct retry counts and exponential delay options", async () => {
    const getLogs = vi.fn().mockRejectedValue(new Error("provider failure"));
    const sleep = vi.fn().mockResolvedValue(undefined);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(1),
      {
        initialChunkBlocks: 1,
        minChunkBlocks: 1,
        maxChunkBlocks: 1,
        maxRetries: 99,
        baseRetryDelayMs: 999_999,
        maxRetryDelayMs: 999_999,
        sleep,
        random: () => 0.5,
      },
    );

    expect(result.retryCount).toBe(20);
    expect(getLogs).toHaveBeenCalledTimes(21);
    expect(sleep.mock.calls.slice(0, 4).map(([delay]) => delay)).toEqual([
      60_000, 120_000, 240_000, 300_000,
    ]);
    expect(sleep.mock.calls.at(-1)?.[0]).toBe(300_000);
  });

  it("falls back from non-finite retry and delay options", async () => {
    const getLogs = vi.fn().mockRejectedValue(new Error("provider failure"));
    const sleep = vi.fn().mockResolvedValue(undefined);

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(1),
      {
        initialChunkBlocks: 1,
        minChunkBlocks: 1,
        maxChunkBlocks: 1,
        maxRetries: Number.POSITIVE_INFINITY,
        baseRetryDelayMs: Number.NaN,
        maxRetryDelayMs: Number.POSITIVE_INFINITY,
        sleep,
        random: () => 0.5,
      },
    );

    expect(result.retryCount).toBe(3);
    expect(getLogs).toHaveBeenCalledTimes(4);
    expect(sleep.mock.calls.map(([delay]) => delay)).toEqual([
      250, 500, 1_000,
    ]);
  });

  it("sanitizes provider details in a terminal error", async () => {
    const getLogs = vi
      .fn()
      .mockRejectedValue(
        new Error(
          "request https://eth-mainnet.g.alchemy.com/v2/SECRET_API_KEY failed",
        ),
      );

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(1),
      BigInt(1),
      {
        initialChunkBlocks: 1,
        minChunkBlocks: 1,
        maxChunkBlocks: 1,
        maxRetries: 0,
      },
    );

    expect(result.error?.message).toBe(
      "Approval history provider request failed.",
    );
    expect(String(result.error?.message)).not.toContain("SECRET_API_KEY");
    expect(String(result.error?.message)).not.toContain("alchemy.com");
  });

  it("returns an empty complete result for an inverted range", async () => {
    const getLogs = vi.fn();

    const result = await scanApprovalHistory(
      { getLogs },
      token,
      owner,
      BigInt(11),
      BigInt(10),
    );

    expect(getLogs).not.toHaveBeenCalled();
    expect(result).toEqual({
      spenders: [],
      spendersTruncated: false,
      status: "complete",
      requestedFromBlock: BigInt(11),
      requestedToBlock: BigInt(10),
      completedThroughBlock: null,
      chunkCount: 0,
      logCount: 0,
      retryCount: 0,
      error: null,
    });
  });
});

describe("approval history config", () => {
  it("uses the documented defaults when values are missing", () => {
    expect(getApprovalHistoryConfig({})).toEqual({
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

  it("parses positive integers and zero confirmations", () => {
    expect(
      getApprovalHistoryConfig({
        APPROVAL_HISTORY_LOOKBACK_BLOCKS: "200000",
        APPROVAL_HISTORY_INITIAL_CHUNK_BLOCKS: "20000",
        APPROVAL_HISTORY_MIN_CHUNK_BLOCKS: "200",
        APPROVAL_HISTORY_MAX_CHUNK_BLOCKS: "60000",
        APPROVAL_HISTORY_CONFIRMATIONS: "0",
        APPROVAL_HISTORY_MAX_RETRIES: "5",
        APPROVAL_HISTORY_MAX_TOKENS: "20",
        APPROVAL_HISTORY_TOKEN_CONCURRENCY: "4",
        APPROVAL_HISTORY_MAX_SPENDERS_PER_TOKEN: "75",
        APPROVAL_HISTORY_ALLOWANCE_BATCH_SIZE: "125",
      }),
    ).toEqual({
      lookbackBlocks: 200_000,
      initialChunkBlocks: 20_000,
      minChunkBlocks: 200,
      maxChunkBlocks: 60_000,
      confirmations: 0,
      maxRetries: 5,
      maxTokens: 20,
      tokenConcurrency: 4,
      maxSpendersPerToken: 75,
      allowanceBatchSize: 125,
    });
  });

  it("falls back for invalid or unsafe integer values", () => {
    expect(
      getApprovalHistoryConfig({
        APPROVAL_HISTORY_LOOKBACK_BLOCKS: "",
        APPROVAL_HISTORY_INITIAL_CHUNK_BLOCKS: "0",
        APPROVAL_HISTORY_MIN_CHUNK_BLOCKS: "-1",
        APPROVAL_HISTORY_MAX_CHUNK_BLOCKS: "12.5",
        APPROVAL_HISTORY_CONFIRMATIONS: "-1",
        APPROVAL_HISTORY_MAX_RETRIES: "Infinity",
        APPROVAL_HISTORY_MAX_TOKENS: "9007199254740992",
        APPROVAL_HISTORY_TOKEN_CONCURRENCY: "not-a-number",
        APPROVAL_HISTORY_MAX_SPENDERS_PER_TOKEN: "0",
        APPROVAL_HISTORY_ALLOWANCE_BATCH_SIZE: "NaN",
      }),
    ).toEqual({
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

  it("clamps valid integers to bounded operational limits", () => {
    expect(
      getApprovalHistoryConfig({
        APPROVAL_HISTORY_LOOKBACK_BLOCKS: "20000000",
        APPROVAL_HISTORY_INITIAL_CHUNK_BLOCKS: "2000000",
        APPROVAL_HISTORY_MIN_CHUNK_BLOCKS: "1",
        APPROVAL_HISTORY_MAX_CHUNK_BLOCKS: "2000000",
        APPROVAL_HISTORY_CONFIRMATIONS: "20000",
        APPROVAL_HISTORY_MAX_RETRIES: "100",
        APPROVAL_HISTORY_MAX_TOKENS: "1000",
        APPROVAL_HISTORY_TOKEN_CONCURRENCY: "100",
        APPROVAL_HISTORY_MAX_SPENDERS_PER_TOKEN: "1000",
        APPROVAL_HISTORY_ALLOWANCE_BATCH_SIZE: "1000",
      }),
    ).toEqual({
      lookbackBlocks: 10_000_000,
      initialChunkBlocks: 1_000_000,
      minChunkBlocks: 1,
      maxChunkBlocks: 1_000_000,
      confirmations: 10_000,
      maxRetries: 20,
      maxTokens: 100,
      tokenConcurrency: 10,
      maxSpendersPerToken: 200,
      allowanceBatchSize: 500,
    });
  });

  it("normalizes chunk sizes so min is not greater than initial or max", () => {
    const config = getApprovalHistoryConfig({
      APPROVAL_HISTORY_INITIAL_CHUNK_BLOCKS: "100",
      APPROVAL_HISTORY_MIN_CHUNK_BLOCKS: "500",
      APPROVAL_HISTORY_MAX_CHUNK_BLOCKS: "200",
    });

    expect(config.minChunkBlocks).toBe(500);
    expect(config.initialChunkBlocks).toBe(500);
    expect(config.maxChunkBlocks).toBe(500);
  });
});
