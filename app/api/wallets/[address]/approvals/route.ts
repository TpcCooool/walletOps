/**
 * 授权风险查询接口 — GET /api/wallets/:address/approvals
 * Approval Risk Endpoint — GET /api/wallets/:address/approvals
 *
 * 该路由是授权风险链路的服务端入口，提供两种扫描模式（?mode=known | history）：
 * This route is the server-side entry point of the approval risk path and offers two scan modes
 * (?mode=known | history):
 *
 *  - known（默认）：用 Alchemy Token API 取当前非零余额 Token，与按链维护的 known spender
 *    清单做笛卡尔组合，再通过 Multicall3 批量读取 allowance。
 *    known (default): fetches current non-zero-balance tokens via the Alchemy Token API, forms the
 *    cartesian product with the per-chain known spender list, then batch-reads allowance via Multicall3.
 *  - history：用户显式触发的历史发现。先鉴权（401/403）再限流（429 + Retry-After；
 *    配额不可用时 503），以"当前块高 − confirmations"为安全上界，按 lookbackBlocks 回看，
 *    对前 maxTokens 个 Token 以 tokenConcurrency 并发执行自适应日志扫描。
 *    history: user-triggered historical discovery. Authenticates first (401/403) then rate-limits
 *    (429 + Retry-After; 503 when the quota backend is unavailable), anchors on
 *    "current block − confirmations" as the safe head, looks back lookbackBlocks, and runs adaptive
 *    log scans over the first maxTokens tokens at tokenConcurrency parallelism.
 *
 * 核心不变量：历史事件只用于"发现候选 spender"，不构成风险证据。两种模式最终都必须
 * 用当前链上 allowance 来判定，失败项与零授权会被丢弃，不会出现在响应里。
 * Core invariant: historical events only discover spender candidates — they are not evidence of
 * risk. Both modes must ultimately decide via the current on-chain allowance; failed reads and
 * zero allowances are dropped and never appear in the response.
 *
 * history 响应额外携带覆盖度元信息：请求区块范围、completedThroughBlock（取各 Token 已完成
 * 高度的最小值，任一 Token 未完成即为 null）、候选截断标记，以及 complete / partial 状态，
 * 使客户端能够区分"扫完了没发现"与"没扫完"。
 * history responses additionally carry coverage metadata: the requested block range,
 * completedThroughBlock (the minimum completed height across tokens, null if any token is
 * incomplete), candidate truncation flags, and a complete / partial status, letting the client
 * tell "scanned everything and found nothing" apart from "did not finish scanning".
 *
 * 底层异常统一经 normalizeApprovalError 映射为稳定的 status / code / message / hint 结构，
 * 上游 provider 的原始报错不会直接泄露给客户端。
 * Low-level exceptions are mapped by normalizeApprovalError onto a stable
 * status / code / message / hint shape, so raw upstream provider errors never reach the client.
 */

import { NextResponse } from "next/server";
import { erc20Abi, formatUnits, getAddress, isAddress, type Address } from "viem";
import {
  assertAlchemySupportedChainId,
  getAlchemyChainConfig,
  getAlchemyPublicClient,
  getAlchemyTokenBalances,
} from "@/lib/alchemy-token-api";
import { apiError, createRequestId } from "@/lib/api/response";
import {
  getKnownSpenders,
  getMaxApprovalTokens,
  getRiskLevel,
  getRiskReason,
  normalizeApprovalError,
  type RiskLevel,
} from "@/lib/approval-helpers";
import {
  getApprovalHistoryConfig,
  scanApprovalHistory,
  type ApprovalHistoryScanResult,
} from "@/lib/approval-history-scanner";
import {
  authorizeApprovalHistoryRequest,
  checkApprovalHistoryRateLimit,
} from "@/lib/approval-history-access";

type ApprovalsRouteContext = {
  params: Promise<{ address: string }>;
};

type ApprovalScanMode = "known" | "history";

type ApprovalRow = {
  tokenAddress: Address;
  tokenSymbol: string;
  tokenDecimals: number;
  spender: Address;
  spenderLabel: string;
  allowanceRaw: string;
  allowanceFormatted: string;
  riskLevel: RiskLevel;
  riskReason: string;
  explorerUrl: string;
};

type TokenHistoryScan = {
  tokenAddress: Address;
  result: ApprovalHistoryScanResult;
};

type TokenCandidateCoverage = {
  discoveredCandidateCount: number;
  queriedDiscoveredCandidateCount: number;
  spendersTruncated: boolean;
};

type AllowanceMulticallResult =
  | { status: "success"; result: unknown }
  | { status: "failure"; error: unknown };

async function mapInBatches<T, R>(
  values: readonly T[],
  concurrency: number,
  mapper: (value: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];

  for (let offset = 0; offset < values.length; offset += concurrency) {
    results.push(
      ...(await Promise.all(
        values.slice(offset, offset + concurrency).map(mapper),
      )),
    );
  }

  return results;
}

/**
 * GET 请求处理 — 查询指定钱包的 Token 授权风险概况
 * GET request handler — query token approval risk overview for a wallet address
 *
 * 通过 Alchemy Token API 获取非零余额 Token 列表，使用 multicall 批量查询对已知 Spender 的授权额度，
 * 并按风险等级从高到低排序返回结果。
 * Gets non-zero balance token list via Alchemy Token API, uses multicall to batch query allowances
 * against known spenders, and returns results sorted by risk level descending.
 *
 * 查询参数：
 * Query parameters:
 *  - chainId: 目标链 ID（必填，必须是 Alchemy 支持的链）
 *  - chainId: Target blockchain ID (required, must be Alchemy-supported chain)
 *
 * 返回内容：
 * Response content:
 *  - 扫描的 Token 数量和检查的 Spender 列表
 *  - Scanned token count and checked spender list
 *  - 每条授权记录的详细信息（token、spender、allowance、风险等级）
 *  - Detailed per-approval info (token, spender, allowance, risk level)
 *  - 风险汇总统计（total / unlimited / high / normal）
 *  - Risk summary statistics (total / unlimited / high / normal)
 *
 * @param request - 包含 chainId 查询参数的 HTTP 请求
 * @param request - HTTP request containing chainId query parameter
 * @param context - 包含钱包地址参数的路由上下文
 * @param context - Route context with wallet address parameter
 * @returns 授权风险检查结果 JSON 或标准化错误响应
 * @returns Approval risk check result JSON or standardized error response
 */
export async function GET(request: Request, { params }: ApprovalsRouteContext) {
  const requestId = createRequestId();
  const { address: addressInput } = await params;

  if (!isAddress(addressInput)) {
    return apiError(
      {
        code: "INVALID_ADDRESS",
        message: "Invalid address format.",
        hint: "Use a checksummed EVM wallet address.",
        requestId,
      },
      400,
    );
  }

  try {
    const url = new URL(request.url);
    const modeInput = url.searchParams.get("mode") ?? "known";

    if (modeInput !== "known" && modeInput !== "history") {
      return apiError(
        {
          code: "INVALID_APPROVAL_SCAN_MODE",
          message: "Invalid approval scan mode.",
          hint: "Use mode=known or mode=history.",
          requestId,
        },
        400,
      );
    }

    const scanMode: ApprovalScanMode = modeInput;

    if (scanMode === "history") {
      const access = await authorizeApprovalHistoryRequest(request);

      if (!access.allowed) {
        return apiError(
          {
            code: access.code,
            message: access.message,
            requestId,
          },
          access.status,
        );
      }

      const rateLimit = await checkApprovalHistoryRateLimit(access.principal);

      if (!rateLimit.allowed) {
        if (rateLimit.reason === "unavailable") {
          return apiError(
            {
              code: "APPROVAL_HISTORY_RATE_LIMIT_UNAVAILABLE",
              message: "Approval history scans are temporarily unavailable.",
              hint: "Retry after the shared rate limiter is available.",
              requestId,
            },
            503,
          );
        }

        const response = apiError(
          {
            code: "APPROVAL_HISTORY_RATE_LIMITED",
            message: "Too many approval history scans.",
            hint: "Retry after the current rate-limit window resets.",
            requestId,
          },
          429,
        );
        response.headers.set(
          "Retry-After",
          rateLimit.retryAfterSeconds.toString(),
        );
        return response;
      }
    }

    const chainId = assertAlchemySupportedChainId(url.searchParams.get("chainId"));
    const owner = getAddress(addressInput);
    const chainConfig = getAlchemyChainConfig(chainId);
    const publicClient = getAlchemyPublicClient(chainId);
    const knownSpenders = getKnownSpenders(chainId);

    const tokens = await getAlchemyTokenBalances({
      address: owner,
      chainId,
      maxTokens: getMaxApprovalTokens(),
    });

    const historyConfig =
      scanMode === "history" ? getApprovalHistoryConfig() : null;
    let historyScans: TokenHistoryScan[] = [];
    let historyFromBlock = BigInt(0);
    let historySafeHead = BigInt(0);

    if (historyConfig) {
      const currentBlock = await publicClient.getBlockNumber();
      const confirmations = BigInt(historyConfig.confirmations);
      historySafeHead =
        currentBlock > confirmations
          ? currentBlock - confirmations
          : BigInt(0);
      const lookbackBlocks = BigInt(historyConfig.lookbackBlocks);
      historyFromBlock =
        historySafeHead + BigInt(1) >= lookbackBlocks
          ? historySafeHead - lookbackBlocks + BigInt(1)
          : BigInt(0);
      const historyTokens = tokens.slice(0, historyConfig.maxTokens);

      historyScans = await mapInBatches(
        historyTokens,
        historyConfig.tokenConcurrency,
        async (token) => ({
          tokenAddress: token.contractAddress,
          result: await scanApprovalHistory(
            publicClient,
            token.contractAddress,
            owner,
            historyFromBlock,
            historySafeHead,
            {
              initialChunkBlocks: historyConfig.initialChunkBlocks,
              minChunkBlocks: historyConfig.minChunkBlocks,
              maxChunkBlocks: historyConfig.maxChunkBlocks,
              maxRetries: historyConfig.maxRetries,
              maxSpenders: historyConfig.maxSpendersPerToken,
            },
          ),
        }),
      );
    }

    const historyScanByToken = new Map(
      historyScans.map((scan) => [scan.tokenAddress.toLowerCase(), scan.result]),
    );
    const candidateCoverageByToken = new Map<string, TokenCandidateCoverage>();
    const completedTokenBlocks = historyScans.map(
      (scan) => scan.result.completedThroughBlock,
    );
    const historyCompletedThroughBlock =
      completedTokenBlocks.length === 0 ||
      completedTokenBlocks.some((block) => block === null)
        ? null
        : (completedTokenBlocks as bigint[]).reduce((lowest, block) =>
            block < lowest ? block : lowest,
          );

    const allowanceCalls = tokens.flatMap((token) =>
      (() => {
        const spenders = new Map(
          knownSpenders.map((spender) => [spender.address.toLowerCase(), spender]),
        );
        const historyScan = historyScanByToken.get(
          token.contractAddress.toLowerCase(),
        );
        const discoveredCandidates = new Map<string, Address>();

        for (const spenderAddress of historyScan?.spenders ?? []) {
          const spender = getAddress(spenderAddress);
          const key = spender.toLowerCase();

          if (!spenders.has(key)) {
            discoveredCandidates.set(key, spender);
          }
        }

        const queriedCandidates = Array.from(discoveredCandidates.values());

        for (const spender of queriedCandidates) {
          spenders.set(spender.toLowerCase(), {
            address: spender,
            label: "Unknown spender",
          });
        }

        if (historyScan) {
          candidateCoverageByToken.set(token.contractAddress.toLowerCase(), {
            discoveredCandidateCount: discoveredCandidates.size,
            queriedDiscoveredCandidateCount: queriedCandidates.length,
            spendersTruncated: historyScan.spendersTruncated,
          });
        }

        return Array.from(spenders.values());
      })().map((spender) => ({
        token,
        spender,
        contract: {
          address: token.contractAddress,
          abi: erc20Abi,
          functionName: "allowance" as const,
          args: [owner, spender.address] as const,
        },
      })),
    );

    const allowanceResults = await (async (): Promise<
      AllowanceMulticallResult[]
    > => {
      if (allowanceCalls.length === 0) {
        return [];
      }

      if (!historyConfig) {
        return (await publicClient.multicall({
          contracts: allowanceCalls.map((call) => call.contract),
          allowFailure: true,
        })) as AllowanceMulticallResult[];
      }

      const results: AllowanceMulticallResult[] = [];

      for (
        let offset = 0;
        offset < allowanceCalls.length;
        offset += historyConfig.allowanceBatchSize
      ) {
        const batch = allowanceCalls.slice(
          offset,
          offset + historyConfig.allowanceBatchSize,
        );
        const batchResults = await publicClient.multicall({
          contracts: batch.map((call) => call.contract),
          allowFailure: true,
        });
        results.push(...(batchResults as AllowanceMulticallResult[]));
      }

      return results;
    })();

    const rows = allowanceCalls
      .map((call, index) => {
        const result = allowanceResults[index];

        if (!result || result.status !== "success") {
          return null;
        }

        const allowance = result.result as bigint;

        if (allowance === BigInt(0)) {
          return null;
        }

        const allowanceFormatted = formatUnits(allowance, call.token.decimals);
        const numericAllowance = Number(allowanceFormatted);
        const riskLevel = getRiskLevel(
          allowance,
          Number.isFinite(numericAllowance)
            ? numericAllowance
            : Number.MAX_SAFE_INTEGER,
        );

        return {
          tokenAddress: call.token.contractAddress,
          tokenSymbol: call.token.symbol,
          tokenDecimals: call.token.decimals,
          spender: call.spender.address,
          spenderLabel: call.spender.label,
          allowanceRaw: allowance.toString(),
          allowanceFormatted,
          riskLevel,
          riskReason: getRiskReason(riskLevel),
          explorerUrl: `${chainConfig.chain.blockExplorers.default.url}/token/${call.token.contractAddress}?a=${owner}`,
        } satisfies ApprovalRow;
      })
      .filter((item): item is ApprovalRow => item !== null)
      .sort((a, b) => {
        const riskWeight = { unlimited: 3, high: 2, normal: 1 };
        return riskWeight[b.riskLevel] - riskWeight[a.riskLevel];
      });

    return NextResponse.json({
      requestId,
      address: owner,
      chainId,
      scanMode,
      network: chainConfig.chain.name,
      source:
        scanMode === "history"
          ? "alchemy_token_balances+approval_logs+known_spenders+allowance"
          : "alchemy_token_balances+known_spenders+allowance",
      coverageNotice:
        scanMode === "history"
          ? "Historical discovery checks current allowances for current non-zero balance tokens using configured known spenders and bounded Approval logs. Coverage is limited to the reported block range."
          : "MVP checks current allowances for tokens with non-zero balances against configured known spenders. It is not a full historical approval index.",
      scannedTokens: tokens.length,
      checkedSpenders: knownSpenders,
      checkedKnownSpenders: knownSpenders,
      ...(historyConfig
        ? {
            historyCoverage: {
              status:
                historyScans.some(
                  (scan) => scan.result.status === "partial",
                ) ||
                tokens.length > historyConfig.maxTokens ||
                Array.from(candidateCoverageByToken.values()).some(
                  (coverage) => coverage.spendersTruncated,
                )
                ? "partial"
                : "complete",
              requestedRange: {
                fromBlock: historyFromBlock.toString(),
                toBlock: historySafeHead.toString(),
              },
              safeHead: historySafeHead.toString(),
              completedThroughBlock:
                historyCompletedThroughBlock?.toString() ?? null,
              scannedTokenCount: historyScans.length,
              cappedTokenCount: Math.max(
                0,
                tokens.length - historyConfig.maxTokens,
              ),
              discoveredTokenSpenderPairCount: historyScans.reduce(
                (count, scan) => count + scan.result.spenders.length,
                0,
              ),
              discoveredCandidateCount: Array.from(
                candidateCoverageByToken.values(),
              ).reduce(
                (count, coverage) =>
                  count + coverage.discoveredCandidateCount,
                0,
              ),
              queriedDiscoveredCandidateCount: Array.from(
                candidateCoverageByToken.values(),
              ).reduce(
                (count, coverage) =>
                  count + coverage.queriedDiscoveredCandidateCount,
                0,
              ),
              spendersTruncated: Array.from(
                candidateCoverageByToken.values(),
              ).some((coverage) => coverage.spendersTruncated),
              completedTokenCount: historyScans.filter(
                (scan) => scan.result.status === "complete",
              ).length,
              partialTokenCount: historyScans.filter(
                (scan) => scan.result.status === "partial",
              ).length,
              tokens: historyScans.map((scan) => ({
                ...(() => {
                  const coverage = candidateCoverageByToken.get(
                    scan.tokenAddress.toLowerCase(),
                  ) ?? {
                    discoveredCandidateCount: 0,
                    queriedDiscoveredCandidateCount: 0,
                    spendersTruncated: false,
                  };

                  return {
                    ...coverage,
                    candidateTruncated: coverage.spendersTruncated,
                  };
                })(),
                tokenAddress: scan.tokenAddress,
                status: scan.result.status,
                requestedRange: {
                  fromBlock: scan.result.requestedFromBlock.toString(),
                  toBlock: scan.result.requestedToBlock.toString(),
                },
                completedThroughBlock:
                  scan.result.completedThroughBlock?.toString() ?? null,
                discoveredSpenderCount: scan.result.spenders.length,
                error: scan.result.error
                  ? {
                      code: scan.result.error.code,
                      message: scan.result.error.message,
                      failedFromBlock:
                        scan.result.error.failedFromBlock.toString(),
                      failedToBlock:
                        scan.result.error.failedToBlock.toString(),
                      attempts: scan.result.error.attempts,
                    }
                  : null,
              })),
            },
          }
        : {}),
      approvals: rows,
      summary: {
        total: rows.length,
        unlimited: rows.filter((item) => item.riskLevel === "unlimited").length,
        high: rows.filter((item) => item.riskLevel === "high").length,
        normal: rows.filter((item) => item.riskLevel === "normal").length,
      },
    });
  } catch (error) {
    const normalizedError = normalizeApprovalError(error);

    console.error("[approvals.check] failed", {
      requestId,
      address: addressInput,
      code: normalizedError.code,
    });

    return apiError(
      {
        code: normalizedError.code,
        message: normalizedError.message,
        hint: normalizedError.hint,
        requestId,
      },
      normalizedError.status,
    );
  }
}
