/**
 * 服务端 Etherscan API 客户端 — 区块链浏览器数据查询
 * Server-side Etherscan API Client — Blockchain explorer data querying
 *
 * 该模块封装了服务端调用 Etherscan API 的 axios 客户端，
 * 专为 Next.js 服务端组件和 API 路由使用，避免将 ETHERSCAN_API_KEY 泄露到浏览器端。
 * 内置了请求节流、Rate Limit 自动重试、API Key 自动注入等能力。
 * This module wraps the axios client for server-side Etherscan API calls,
 * designed exclusively for Next.js Server Components and API routes to avoid
 * leaking ETHERSCAN_API_KEY to the browser. Built-in capabilities include
 * request throttling, automatic rate-limit retry, and automatic API key injection.
 *
 * ⚠️ 安全提示：严禁在客户端组件中导入或调用 etherscanApi 实例！
 * ⚠️ Security Warning: It is strictly forbidden to import or call the etherscanApi
 * instance in client components!
 *
 * 主要功能：
 * Main features:
 *  1. 通过环境变量配置 ETHERSCAN_API_URL / ETHERSCAN_CHAIN_ID / ETHERSCAN_API_KEY
 *     Configure ETHERSCAN_API_URL / ETHERSCAN_CHAIN_ID / ETHERSCAN_API_KEY via env vars
 *  2. 最小请求间隔控制（默认 550ms），遵循 Etherscan 免费版 API 频率限制
 *     Minimum request interval control (default 550ms), following Etherscan free tier rate limits
 *  3. 请求前自动注入 apikey 和 chainid 参数
 *     Automatically inject apikey and chainid parameters before request
 *  4. 检测到 Etherscan rate limit 时自动重试（最多 2 次，指数退避）
 *     Automatic retry on Etherscan rate limit (up to 2 times, exponential backoff)
 *  5. 统一的错误日志输出，便于排查线上问题
 *     Unified error log output for easier production troubleshooting
 */

import axios from "axios";

/**
 * 默认 Etherscan 链 ID — 从环境变量读取或回退到以太坊主网（1）
 * Default Etherscan Chain ID — Read from env var or fallback to Ethereum Mainnet (1)
 *
 * 用于所有 Etherscan 请求的默认 chainid 参数值。
 * Used as the default chainid parameter value for all Etherscan requests.
 */
const defaultChainId = process.env.ETHERSCAN_CHAIN_ID?.trim() || "1";

/**
 * 默认 Etherscan API 基础 URL — v2 版本端点
 * Default Etherscan API Base URL — v2 version endpoint
 *
 * 可以通过环境变量 ETHERSCAN_API_URL 覆盖（例如接入私有代理或其他 Etherscan 兼容节点）。
 * Can be overridden via env var ETHERSCAN_API_URL (e.g. for private proxies
 * or other Etherscan-compatible nodes).
 */
const defaultEtherscanApiUrl = "https://api.etherscan.io/v2/api";

/**
 * 默认最小请求间隔（毫秒） — 550ms 对应免费版约 5 次/秒上限
 * Default Minimum Request Interval (ms) — 550ms corresponds to ~5 req/s free tier limit
 *
 * 可以通过环境变量 ETHERSCAN_MIN_INTERVAL_MS 自定义调整（非负整数）。
 * Can be customized via env var ETHERSCAN_MIN_INTERVAL_MS (non-negative integer).
 */
const defaultMinIntervalMs = 550;

/**
 * 已解析的最小请求间隔配置值
 * Parsed minimum request interval config value
 */
const configuredMinIntervalMs = process.env.ETHERSCAN_MIN_INTERVAL_MS?.trim();

/**
 * 已解析为数字的最小请求间隔（若无效则为 NaN）
 * Parsed numeric minimum request interval (NaN if invalid)
 */
const parsedMinIntervalMs = configuredMinIntervalMs
  ? Number(configuredMinIntervalMs)
  : NaN;

/**
 * 最终生效的最小请求间隔（毫秒）
 * Final effective minimum request interval in milliseconds
 *
 * 取值优先级：环境变量合法值 > 默认值 550ms
 * Priority: valid env var value > default 550ms
 */
const minRequestIntervalMs =
  Number.isFinite(parsedMinIntervalMs) && parsedMinIntervalMs >= 0
  ? parsedMinIntervalMs
  : defaultMinIntervalMs;

/**
 * 下一次允许发起 Etherscan 请求的时间戳（毫秒）
 * Timestamp of the next allowed Etherscan request (milliseconds)
 */
let nextRequestAt = 0;

/**
 * 请求队列 Promise — 保证所有 Etherscan 请求按顺序执行并遵守最小间隔
 * Request Queue Promise — Guarantees all Etherscan requests execute in order
 * and respect the minimum interval
 */
let requestQueue = Promise.resolve();

/**
 * 等待 Etherscan 请求槽位 — 串行化+节流控制
 * Wait for Etherscan Request Slot — Serialization + throttling control
 *
 * 通过 Promise 链式队列确保请求按序执行，同时根据 minRequestIntervalMs
 * 在两次请求之间插入必要的延迟。使用 finally 确保即使请求异常也能释放下一个槽位。
 * Ensures requests execute in order via a Promise chain queue, while inserting
 * necessary delay between two requests based on minRequestIntervalMs. Uses
 * finally to guarantee the next slot is released even if the request throws.
 */
async function waitForEtherscanSlot() {
  const previousRequest = requestQueue;
  let releaseCurrentRequest: () => void = () => {};

  requestQueue = new Promise((resolve) => {
    releaseCurrentRequest = resolve;
  });

  await previousRequest;

  try {
    const delayMs = Math.max(0, nextRequestAt - Date.now());

    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    nextRequestAt = Date.now() + minRequestIntervalMs;
  } finally {
    releaseCurrentRequest();
  }
}

/**
 * 简单延时辅助函数 — setTimeout 的 Promise 包装
 * Simple Sleep Helper Function — Promise wrapper for setTimeout
 *
 * @param ms 需要等待的毫秒数
 *           Number of milliseconds to wait
 * @returns 在指定毫秒后 resolve 的 Promise
 *          Promise that resolves after the specified milliseconds
 */
function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 检测是否为 Etherscan Rate Limit 响应 — status=0 且 result 包含 "rate limit"
 * Detect Etherscan Rate Limit Response — status=0 and result contains "rate limit"
 *
 * Etherscan 在触发频率限制时仍返回 HTTP 200，但业务层 status 为 "0"，
 * 且 result 字段会包含 "Max rate limit reached" 等提示信息。
 * Etherscan still returns HTTP 200 when triggering rate limit, but the business
 * layer status is "0" and the result field will contain hints like "Max rate limit reached".
 *
 * @param payload Etherscan API 返回的原始响应体对象
 *                Raw response body object returned by Etherscan API
 * @returns 是否为速率限制响应
 *          Whether it is a rate limit response
 */
function isEtherscanRateLimit(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return false;
  }

  const data = payload as { status?: unknown; result?: unknown };

  return (
    data.status === "0" &&
    typeof data.result === "string" &&
    data.result.toLowerCase().includes("rate limit")
  );
}

/**
 * Etherscan API axios 客户端实例 — 仅限服务端使用
 * Etherscan API Axios Client Instance — Server-side use only
 *
 * 该实例配置了以下自动处理逻辑：
 * This instance is configured with the following automatic handling logic:
 *  - 请求拦截器：注入 chainid + apikey 参数、检查客户端误用警告、请求节流
 *    Request interceptor: inject chainid + apikey params, warn on client misuse, request throttling
 *  - 响应拦截器：rate limit 自动重试（最多2次）、逻辑错误日志记录、网络错误统一日志
 *    Response interceptor: rate limit auto-retry (max 2), logic error logging,
 *    unified network error logging
 */
export const etherscanApi = axios.create({
  baseURL: process.env.ETHERSCAN_API_URL?.trim() || defaultEtherscanApiUrl,
  timeout: 60000,
});

/**
 * Etherscan 请求拦截器 — 自动注入参数+节流+安全检查
 * Etherscan Request Interceptor — Auto-inject params + throttling + safety check
 *
 * 在每次请求发出前执行：
 * Executes before each request is sent:
 *  1. 等待请求槽位（串行化+最小间隔）
 *     Wait for request slot (serialization + minimum interval)
 *  2. 检查是否在客户端意外使用，发出警告
 *     Check if accidentally used on client side, emit warning
 *  3. 检查 API KEY 是否配置，缺失时发出警告
 *     Check if API KEY is configured, emit warning if missing
 *  4. 自动将 chainid 和 apikey 追加到 query params 中
 *     Automatically append chainid and apikey to query params
 */
// Add interceptor to automatically inject API key and handle proxies if needed
etherscanApi.interceptors.request.use(async (config) => {
  await waitForEtherscanSlot();

  // Ensure we're on the server
  if (typeof window !== "undefined") {
    console.warn("etherscanApi should only be used on the server side!");
  }

  const apiKey = process.env.ETHERSCAN_API_KEY;
  if (!apiKey) {
    console.warn("ETHERSCAN_API_KEY is not set in environment variables");
  }

  // Automatically append the apikey to all requests
  config.params = {
    chainid: defaultChainId,
    ...config.params,
    apikey: apiKey,
  };

  return config;
});

/**
 * Etherscan 响应拦截器 — 统一处理 rate limit 重试与错误日志
 * Etherscan Response Interceptor — Unified rate limit retry and error logging
 *
 * 成功响应处理：
 * Success response handling:
 *  - 检测到 rate limit 错误时，自动重试最多 2 次，每次间隔递增（1s → 2s）
 *    When rate limit error detected, auto retry up to 2 times with increasing interval (1s → 2s)
 *  - 检测到 Etherscan 返回 status="0" 且非"No transactions found"时，打印错误日志
 *    When Etherscan returns status="0" and not "No transactions found", print error log
 *    （不直接抛出，因为 status=0 在部分空列表场景是可接受的）
 *    (Does not throw directly, since status=0 is acceptable in some empty list scenarios)
 *
 * 失败响应处理：
 * Failure response handling:
 *  - 统一打印网络错误日志，然后继续抛出错误供上层处理
 *    Uniformly print network error log, then continue throwing the error for upper layer handling
 */
// Add interceptor for standardized error handling
etherscanApi.interceptors.response.use(
  async (response) => {
    if (isEtherscanRateLimit(response.data)) {
      const retryableConfig = response.config as typeof response.config & {
        etherscanRetryCount?: number;
      };
      const retryCount = retryableConfig.etherscanRetryCount ?? 0;

      if (retryCount < 2) {
        retryableConfig.etherscanRetryCount = retryCount + 1;
        await sleep((retryCount + 1) * 1000);
        return etherscanApi.request(retryableConfig);
      }
    }

    // Etherscan usually returns 200 OK but with status "0" for logical errors
    if (response.data && response.data.status === "0" && response.data.message !== "No transactions found") {
      console.error("Etherscan API Error:", response.data.result);
      // We don't throw here immediately because sometimes status "0" is acceptable (e.g., empty lists)
      // but we log it for debugging.
    }
    return response;
  },
  (error) => {
    console.error("Etherscan API Network Error:", error.message);
    return Promise.reject(error);
  }
);
