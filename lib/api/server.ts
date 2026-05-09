import axios from "axios";
import { HttpsProxyAgent } from "https-proxy-agent";

/**
 * Server-side Etherscan API Client
 * This should ONLY be used in server components or API routes
 * to prevent leaking the API key to the client.
 */
const proxyUrl = process.env.ETHERSCAN_PROXY_URL;
const defaultChainId = process.env.ETHERSCAN_CHAIN_ID?.trim() || "1";
const defaultEtherscanApiUrl = "https://api.etherscan.io/v2/api";
const defaultMinIntervalMs = 550;
const configuredMinIntervalMs = process.env.ETHERSCAN_MIN_INTERVAL_MS?.trim();
const parsedMinIntervalMs = configuredMinIntervalMs
  ? Number(configuredMinIntervalMs)
  : NaN;
const minRequestIntervalMs =
  Number.isFinite(parsedMinIntervalMs) && parsedMinIntervalMs >= 0
  ? parsedMinIntervalMs
  : defaultMinIntervalMs;

let nextRequestAt = 0;
let requestQueue = Promise.resolve();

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

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

export const etherscanApi = axios.create({
  baseURL: process.env.ETHERSCAN_API_URL?.trim() || defaultEtherscanApiUrl,
  timeout: 10000,
  // Automatically configure proxy if environment variable is set
  ...(proxyUrl ? { httpsAgent: new HttpsProxyAgent(proxyUrl) } : {}),
});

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
