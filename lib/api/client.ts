import axios from "axios";
import { HttpsProxyAgent } from "https-proxy-agent";

/**
 * Server-side Etherscan API Client
 * This should ONLY be used in server components or API routes
 * to prevent leaking the API key to the client.
 */
const proxyUrl = process.env.ETHERSCAN_PROXY_URL;

export const etherscanApi = axios.create({
  baseURL: process.env.ETHERSCAN_API_URL || "https://api.etherscan.io/api",
  timeout: 10000,
  // Automatically configure proxy if environment variable is set
  ...(proxyUrl ? { httpsAgent: new HttpsProxyAgent(proxyUrl) } : {}),
});

// Add interceptor to automatically inject API key and handle proxies if needed
etherscanApi.interceptors.request.use((config) => {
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
    ...config.params,
    apikey: apiKey,
  };

  return config;
});

// Add interceptor for standardized error handling
etherscanApi.interceptors.response.use(
  (response) => {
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

/**
 * Client-side API Client for our internal Next.js API routes
 */
export const internalApi = axios.create({
  baseURL: "/api",
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

internalApi.interceptors.response.use(
  (response) => response.data,
  (error) => {
    console.error("Internal API Error:", error?.response?.data || error.message);
    return Promise.reject(error?.response?.data || error);
  }
);
