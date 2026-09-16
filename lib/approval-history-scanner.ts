/**
 * 授权历史自适应扫描模块 — 有界、可降级的历史 Spender 发现
 * Approval History Adaptive Scanner — Bounded, gracefully-degrading historical spender discovery
 *
 * 该模块实现 ERC-20 Approval 事件的分块日志扫描：以固定的安全确认高度为扫描上界，
 * 从 fromBlock 起逐块推进，并在运行过程中依据 provider 的成功/失败反馈自适应调整
 * 区块窗口大小，避免因单次请求范围过大被 RPC 拒绝。
 * This module implements chunked log scanning for ERC-20 Approval events: the scan is anchored
 * to a fixed safe confirmation height, advances from fromBlock chunk by chunk, and adaptively
 * resizes the block window based on provider success/failure feedback, so an oversized single
 * request never gets rejected by the RPC.
 *
 * 自适应策略：
 * Adaptive strategy:
 *  - 连续 2 个块成功后窗口翻倍，上限 maxChunkBlocks（默认 50,000 块）
 *    Window doubles after 2 consecutive successful chunks, capped at maxChunkBlocks (default 50,000)
 *  - 请求失败时依据失败上界 failedChunkUpperBound 与迄今最大成功窗口做二分收缩，
 *    下限 minChunkBlocks（默认 100 块）
 *    On failure, binary-searches downward between the failed upper bound and the largest successful
 *    window so far, down to minChunkBlocks (default 100)
 *  - 退避时长 = max(指数退避 × 抖动, 上游 Retry-After)，指数退避上限 maxRetryDelayMs
 *    Backoff = max(exponential backoff × jitter, upstream Retry-After), capped at maxRetryDelayMs
 *
 * 降级语义：
 * Degradation semantics:
 *  - Retry-After 超过 maxRetryAfterMs，或最小块重试次数耗尽时提前返回
 *    Returns early when Retry-After exceeds maxRetryAfterMs, or the minimum-chunk retry budget runs out
 *  - 提前返回时 status 为 "partial" 并附带 completedThroughBlock，绝不伪装成完整覆盖
 *    Early returns set status to "partial" with completedThroughBlock — full coverage is never faked
 *  - spender 在扫描过程中即时去重，超过 maxSpenders 时截断并置 spendersTruncated
 *    Spenders are deduplicated in-flight, truncated at maxSpenders, and flagged via spendersTruncated
 *
 * 注意：本模块只负责"发现候选 spender"。历史事件不等于当前授权，
 * 调用方仍需重新读取链上 allowance 才能确认风险。
 * Note: this module only discovers spender candidates. A historical event is not a current
 * approval — callers must re-read on-chain allowance before treating any candidate as a live risk.
 */

import { getAddress, isAddress, parseAbiItem, type Address } from "viem";

export const erc20ApprovalEvent = parseAbiItem(
  "event Approval(address indexed owner, address indexed spender, uint256 value)",
);

export type ApprovalHistoryConfig = {
  lookbackBlocks: number;
  initialChunkBlocks: number;
  minChunkBlocks: number;
  maxChunkBlocks: number;
  confirmations: number;
  maxRetries: number;
  maxTokens: number;
  tokenConcurrency: number;
  maxSpendersPerToken: number;
  allowanceBatchSize: number;
};

export const DEFAULT_APPROVAL_HISTORY_CONFIG: Readonly<ApprovalHistoryConfig> = {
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
};

export function getApprovalHistoryConfig(
  environment: Record<string, string | undefined> = process.env,
): ApprovalHistoryConfig {
  const minChunkBlocks = readNumber(
    environment.APPROVAL_HISTORY_MIN_CHUNK_BLOCKS,
    DEFAULT_APPROVAL_HISTORY_CONFIG.minChunkBlocks,
    1_000_000,
  );
  const maxChunkBlocks = Math.max(
    minChunkBlocks,
    readNumber(
      environment.APPROVAL_HISTORY_MAX_CHUNK_BLOCKS,
      DEFAULT_APPROVAL_HISTORY_CONFIG.maxChunkBlocks,
      1_000_000,
    ),
  );
  const initialChunkBlocks = clamp(
    readNumber(
      environment.APPROVAL_HISTORY_INITIAL_CHUNK_BLOCKS,
      DEFAULT_APPROVAL_HISTORY_CONFIG.initialChunkBlocks,
      1_000_000,
    ),
    minChunkBlocks,
    maxChunkBlocks,
  );

  return {
    lookbackBlocks: readNumber(
      environment.APPROVAL_HISTORY_LOOKBACK_BLOCKS,
      DEFAULT_APPROVAL_HISTORY_CONFIG.lookbackBlocks,
      10_000_000,
    ),
    initialChunkBlocks,
    minChunkBlocks,
    maxChunkBlocks,
    confirmations: readNumber(
      environment.APPROVAL_HISTORY_CONFIRMATIONS,
      DEFAULT_APPROVAL_HISTORY_CONFIG.confirmations,
      10_000,
      true,
    ),
    maxRetries: readNumber(
      environment.APPROVAL_HISTORY_MAX_RETRIES,
      DEFAULT_APPROVAL_HISTORY_CONFIG.maxRetries,
      20,
    ),
    maxTokens: readNumber(
      environment.APPROVAL_HISTORY_MAX_TOKENS,
      DEFAULT_APPROVAL_HISTORY_CONFIG.maxTokens,
      100,
    ),
    tokenConcurrency: readNumber(
      environment.APPROVAL_HISTORY_TOKEN_CONCURRENCY,
      DEFAULT_APPROVAL_HISTORY_CONFIG.tokenConcurrency,
      10,
    ),
    maxSpendersPerToken: readNumber(
      environment.APPROVAL_HISTORY_MAX_SPENDERS_PER_TOKEN,
      DEFAULT_APPROVAL_HISTORY_CONFIG.maxSpendersPerToken,
      200,
    ),
    allowanceBatchSize: readNumber(
      environment.APPROVAL_HISTORY_ALLOWANCE_BATCH_SIZE,
      DEFAULT_APPROVAL_HISTORY_CONFIG.allowanceBatchSize,
      500,
    ),
  };
}

function readNumber(
  value: string | undefined,
  fallback: number,
  maximum: number,
  allowZero = false,
): number {
  const parsed = Number(value?.trim());
  const minimum = allowZero ? 0 : 1;

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < minimum ||
    value?.trim() === ""
  ) {
    return fallback;
  }

  return Math.min(parsed, maximum);
}

type ApprovalLogRequest = {
  address: Address;
  event: typeof erc20ApprovalEvent;
  args: { owner: Address };
  fromBlock: bigint;
  toBlock: bigint;
  strict: true;
};

export type ApprovalLogClient = {
  getLogs: (request: ApprovalLogRequest) => Promise<readonly unknown[]>;
};

export type ApprovalHistoryScanOptions = {
  initialChunkBlocks?: number;
  minChunkBlocks?: number;
  maxChunkBlocks?: number;
  maxRetries?: number;
  baseRetryDelayMs?: number;
  maxRetryDelayMs?: number;
  maxRetryAfterMs?: number;
  maxSpenders?: number;
  sleep?: (milliseconds: number) => Promise<void>;
  random?: () => number;
};

export type ApprovalHistoryTerminalError = {
  code: "APPROVAL_HISTORY_PROVIDER_ERROR";
  message: string;
  failedFromBlock: bigint;
  failedToBlock: bigint;
  attempts: number;
};

export type ApprovalHistoryScanResult = {
  spenders: Address[];
  spendersTruncated: boolean;
  status: "complete" | "partial";
  requestedFromBlock: bigint;
  requestedToBlock: bigint;
  completedThroughBlock: bigint | null;
  chunkCount: number;
  logCount: number;
  retryCount: number;
  error: ApprovalHistoryTerminalError | null;
};

export async function scanApprovalHistory(
  client: ApprovalLogClient,
  token: Address,
  owner: Address,
  fromBlock: bigint,
  toBlock: bigint,
  options: ApprovalHistoryScanOptions = {},
): Promise<ApprovalHistoryScanResult> {
  const normalizedOptions = normalizeScanOptions(options);
  const minChunkBlocks = BigInt(normalizedOptions.minChunkBlocks);
  const maxChunkBlocks = BigInt(normalizedOptions.maxChunkBlocks);
  let chunkSize = BigInt(normalizedOptions.initialChunkBlocks);
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;
  const maxRetries = normalizedOptions.maxRetries;
  const baseRetryDelayMs = normalizedOptions.baseRetryDelayMs;
  const maxRetryDelayMs = normalizedOptions.maxRetryDelayMs;
  const maxRetryAfterMs = normalizedOptions.maxRetryAfterMs;
  const maxSpenders = normalizedOptions.maxSpenders;
  let cursor = fromBlock;
  let completedThroughBlock: bigint | null = null;
  let chunkCount = 0;
  let logCount = 0;
  let retryCount = 0;
  let consecutiveRetryCount = 0;
  let minChunkRetryCount = 0;
  let successfulChunksAtCurrentSize = 0;
  let largestSuccessfulChunkSize: bigint | null = null;
  let failedChunkUpperBound: bigint | null = null;
  const spenders = new Map<string, Address>();
  let spendersTruncated = false;

  async function waitBeforeRetry(error: unknown): Promise<void> {
    const retryIndex = consecutiveRetryCount;
    const jitter = 0.5 + clamp(random(), 0, 1);
    const exponentialDelay =
      baseRetryDelayMs * 2 ** Math.min(retryIndex, 30) * jitter;
    const retryAfterMs = getRetryAfterMs(error) ?? 0;
    const cappedBackoff = Math.min(
      maxRetryDelayMs,
      Math.round(exponentialDelay),
    );
    const delay = Math.max(retryAfterMs, cappedBackoff);

    retryCount += 1;
    consecutiveRetryCount += 1;
    await sleep(delay);
  }

  while (cursor <= toBlock) {
    const chunkToBlock = minBigInt(cursor + chunkSize - BigInt(1), toBlock);

    try {
      const logs = await client.getLogs({
        address: token,
        event: erc20ApprovalEvent,
        args: { owner },
        fromBlock: cursor,
        toBlock: chunkToBlock,
        strict: true,
      });

      logCount += logs.length;
      for (const log of logs) {
        const spender = (log as { args?: { spender?: unknown } } | null)?.args
          ?.spender;

        if (typeof spender === "string" && isAddress(spender)) {
          const checksummedSpender = getAddress(spender);
          const spenderKey = checksummedSpender.toLowerCase();

          if (!spenders.has(spenderKey)) {
            if (spenders.size < maxSpenders) {
              spenders.set(spenderKey, checksummedSpender);
            } else {
              spendersTruncated = true;
            }
          }
        }
      }
    } catch (error) {
      successfulChunksAtCurrentSize = 0;
      const attemptedBlocks = chunkToBlock - cursor + BigInt(1);
      failedChunkUpperBound =
        failedChunkUpperBound === null
          ? attemptedBlocks
          : minBigInt(failedChunkUpperBound, attemptedBlocks);
      const retryAfterMs = getRetryAfterMs(error);

      if (
        retryAfterMs !== null &&
        (!Number.isFinite(retryAfterMs) || retryAfterMs > maxRetryAfterMs)
      ) {
        return {
          spenders: Array.from(spenders.values()),
          spendersTruncated,
          status: "partial",
          requestedFromBlock: fromBlock,
          requestedToBlock: toBlock,
          completedThroughBlock,
          chunkCount,
          logCount,
          retryCount,
          error: {
            code: "APPROVAL_HISTORY_PROVIDER_ERROR",
            message: "Approval history provider request failed.",
            failedFromBlock: cursor,
            failedToBlock: chunkToBlock,
            attempts:
              attemptedBlocks <= minChunkBlocks
                ? minChunkRetryCount + 1
                : 1,
          },
        };
      }

      if (attemptedBlocks <= minChunkBlocks) {
        if (minChunkRetryCount >= maxRetries) {
          return {
            spenders: Array.from(spenders.values()),
            spendersTruncated,
            status: "partial",
            requestedFromBlock: fromBlock,
            requestedToBlock: toBlock,
            completedThroughBlock,
            chunkCount,
            logCount,
            retryCount,
            error: {
              code: "APPROVAL_HISTORY_PROVIDER_ERROR",
              message: "Approval history provider request failed.",
              failedFromBlock: cursor,
              failedToBlock: chunkToBlock,
              attempts: minChunkRetryCount + 1,
            },
          };
        }

        minChunkRetryCount += 1;
        await waitBeforeRetry(error);
        continue;
      }

      chunkSize =
        largestSuccessfulChunkSize !== null &&
        largestSuccessfulChunkSize < failedChunkUpperBound
          ? largestSuccessfulChunkSize
          : maxBigInt(minChunkBlocks, attemptedBlocks / BigInt(2));
      await waitBeforeRetry(error);
      continue;
    }

    chunkCount += 1;
    consecutiveRetryCount = 0;
    minChunkRetryCount = 0;
    completedThroughBlock = chunkToBlock;
    const successfulBlocks = chunkToBlock - cursor + BigInt(1);
    cursor = chunkToBlock + BigInt(1);
    successfulChunksAtCurrentSize += 1;
    largestSuccessfulChunkSize =
      largestSuccessfulChunkSize === null
        ? successfulBlocks
        : maxBigInt(largestSuccessfulChunkSize, successfulBlocks);

    if (successfulChunksAtCurrentSize >= 2) {
      let nextChunkSize = chunkSize;

      if (failedChunkUpperBound === null) {
        nextChunkSize = minBigInt(chunkSize * BigInt(2), maxChunkBlocks);
      } else if (
        largestSuccessfulChunkSize < failedChunkUpperBound - BigInt(1)
      ) {
        nextChunkSize =
          largestSuccessfulChunkSize +
          (failedChunkUpperBound - largestSuccessfulChunkSize) / BigInt(2);
      }

      if (nextChunkSize !== chunkSize) {
        chunkSize = nextChunkSize;
        successfulChunksAtCurrentSize = 0;
      }
    }
  }

  return {
    spenders: Array.from(spenders.values()),
    spendersTruncated,
    status: "complete",
    requestedFromBlock: fromBlock,
    requestedToBlock: toBlock,
    completedThroughBlock,
    chunkCount,
    logCount,
    retryCount,
    error: null,
  };
}

function normalizeScanOptions(options: ApprovalHistoryScanOptions): {
  initialChunkBlocks: number;
  minChunkBlocks: number;
  maxChunkBlocks: number;
  maxRetries: number;
  baseRetryDelayMs: number;
  maxRetryDelayMs: number;
  maxRetryAfterMs: number;
  maxSpenders: number;
} {
  const minChunkBlocks = normalizePositiveInteger(
    options.minChunkBlocks,
    100,
    1_000_000,
  );
  const maxChunkBlocks = Math.max(
    minChunkBlocks,
    normalizePositiveInteger(options.maxChunkBlocks, 50_000, 1_000_000),
  );
  const initialChunkBlocks = clamp(
    normalizePositiveInteger(options.initialChunkBlocks, 10_000, 1_000_000),
    minChunkBlocks,
    maxChunkBlocks,
  );
  const baseRetryDelayMs = normalizeNonNegativeNumber(
    options.baseRetryDelayMs,
    250,
    60_000,
  );
  const maxRetryDelayMs = Math.max(
    baseRetryDelayMs,
    normalizeNonNegativeNumber(options.maxRetryDelayMs, 5_000, 300_000),
  );

  return {
    initialChunkBlocks,
    minChunkBlocks,
    maxChunkBlocks,
    maxRetries: normalizeNonNegativeInteger(options.maxRetries, 3, 20),
    baseRetryDelayMs,
    maxRetryDelayMs,
    maxRetryAfterMs: normalizeNonNegativeNumber(
      options.maxRetryAfterMs,
      60_000,
      300_000,
    ),
    maxSpenders: normalizePositiveInteger(
      options.maxSpenders,
      DEFAULT_APPROVAL_HISTORY_CONFIG.maxSpendersPerToken,
      10_000,
    ),
  };
}

function normalizePositiveInteger(
  value: number | undefined,
  fallback: number,
  maximum: number,
): number {
  if (!Number.isSafeInteger(value) || (value ?? 0) <= 0) {
    return fallback;
  }

  return Math.min(value as number, maximum);
}

function normalizeNonNegativeInteger(
  value: number | undefined,
  fallback: number,
  maximum: number,
): number {
  if (!Number.isSafeInteger(value) || (value ?? -1) < 0) {
    return fallback;
  }

  return Math.min(value as number, maximum);
}

function normalizeNonNegativeNumber(
  value: number | undefined,
  fallback: number,
  maximum: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return fallback;
  }

  return Math.min(Math.floor(value), maximum);
}

function getRetryAfterMs(error: unknown): number | null {
  if (!isRecord(error)) {
    return null;
  }

  const explicitMilliseconds = parseNonNegativeNumber(error.retryAfterMs);
  if (explicitMilliseconds !== null) {
    return explicitMilliseconds;
  }

  const directSeconds = parseRetryAfterValue(error.retryAfter);
  if (directSeconds !== null) {
    return directSeconds;
  }

  const directHeader = getHeaderValue(error.headers, "retry-after");
  if (directHeader !== null) {
    return parseRetryAfterValue(directHeader);
  }

  if (isRecord(error.response)) {
    const responseHeader = getHeaderValue(
      error.response.headers,
      "retry-after",
    );
    if (responseHeader !== null) {
      return parseRetryAfterValue(responseHeader);
    }
  }

  return null;
}

function getHeaderValue(headers: unknown, name: string): unknown {
  if (!isRecord(headers)) {
    return null;
  }

  if (typeof headers.get === "function") {
    return (headers.get as (headerName: string) => unknown)(name);
  }

  const matchingEntry = Object.entries(headers).find(
    ([headerName]) => headerName.toLowerCase() === name.toLowerCase(),
  );
  return matchingEntry?.[1] ?? null;
}

function parseRetryAfterValue(value: unknown): number | null {
  if (typeof value === "number") {
    if (value < 0 || Number.isNaN(value)) {
      return null;
    }

    const milliseconds = value * 1_000;
    return Number.isFinite(milliseconds)
      ? milliseconds
      : Number.POSITIVE_INFINITY;
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return null;
  }

  const numericSeconds = Number(trimmedValue);
  if (!Number.isNaN(numericSeconds) && numericSeconds >= 0) {
    const milliseconds = numericSeconds * 1_000;
    return Number.isFinite(milliseconds)
      ? milliseconds
      : Number.POSITIVE_INFINITY;
  }

  const timestamp = Date.parse(trimmedValue);
  return Number.isNaN(timestamp) ? null : Math.max(0, timestamp - Date.now());
}

function parseNonNegativeNumber(value: unknown): number | null {
  const parsed = typeof value === "string" ? Number(value.trim()) : value;

  return typeof parsed === "number" && Number.isFinite(parsed) && parsed >= 0
    ? parsed
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function defaultSleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function minBigInt(left: bigint, right: bigint): bigint {
  return left < right ? left : right;
}

function maxBigInt(left: bigint, right: bigint): bigint {
  return left > right ? left : right;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}
