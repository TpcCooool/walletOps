/**
 * providers — 全局 Web3 Provider 配置
 * providers — global Web3 Provider configuration
 *
 * 客户端组件，集中配置整个应用所需的所有 Web3 相关 Provider 层。
 * Client-side component that centrally configures all Web3-related Provider layers required by the application.
 * 主要职责：
 * Main responsibilities:
 *  1. 配置 Wagmi（以太坊 React Hooks 库）的链信息和 RPC 节点
 *     Configure Wagmi (Ethereum React Hooks library) chain info and RPC endpoints
 *  2. 配置 RainbowKit 钱包连接 UI 组件库
 *     Configure RainbowKit wallet connection UI component library
 *  3. 集成 React Query（TanStack Query）进行数据缓存和状态管理
 *     Integrate React Query (TanStack Query) for data caching and state management
 *  4. 支持多链：主网、Arbitrum、Optimism、BSC、Base、Polygon、Sepolia
 *     Support multiple chains: Mainnet, Arbitrum, Optimism, BSC, Base, Polygon, Sepolia
 *
 * 环境变量说明：所有 NEXT_PUBLIC_* 前缀的 RPC 都可以通过 .env.local 覆盖，
 * 未配置时回退到 wagmi/chains 内置的公共 RPC 节点。
 * Environment variables: All NEXT_PUBLIC_* prefixed RPCs can be overridden via .env.local,
 * falling back to built-in public RPC nodes in wagmi/chains when not configured.
 */

"use client";

import "@rainbow-me/rainbowkit/styles.css";

import { RainbowKitProvider, getDefaultConfig } from "@rainbow-me/rainbowkit";
import { injectedWallet } from "@rainbow-me/rainbowkit/wallets";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { WagmiProvider, http } from "wagmi";
import {
  arbitrum,
  base,
  bsc,
  mainnet,
  optimism,
  polygon,
  sepolia,
} from "wagmi/chains";

/**
 * WalletConnect Project ID — 钱包连接项目标识
 * WalletConnect Project ID — wallet connection project identifier
 *
 * 从环境变量读取 WalletConnect Cloud 的 Project ID。
 * Reads the WalletConnect Cloud Project ID from environment variables.
 * 若未配置，则仅使用浏览器注入钱包（如 MetaMask），不启用 WalletConnect 协议。
 * If not configured, only use browser-injected wallets (e.g. MetaMask) and do not enable WalletConnect protocol.
 */
const walletConnectProjectId =
  process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim();

/**
 * 支持的链列表 — 多链配置数组
 * Supported chains list — multi-chain configuration array
 *
 * 列出应用支持的所有 EVM 兼容链，包含主网和测试网 Sepolia。
 * Lists all EVM-compatible chains supported by the application, including Mainnet and Sepolia testnet.
 * 使用 as const 保证 TypeScript 类型推断为字面量元组类型。
 * Uses as const to ensure TypeScript type inference as literal tuple type.
 */
const walletChains = [
  mainnet,
  arbitrum,
  optimism,
  bsc,
  base,
  polygon,
  sepolia,
] as const;

/**
 * RPC 传输选项 — HTTP 请求配置
 * RPC transport options — HTTP request configuration
 *
 * 配置所有链 RPC 请求的超时和重试策略。
 * Configures timeout and retry policy for all chain RPC requests.
 * retryCount: 0 表示失败后不自动重试，避免重复消耗 RPC 额度
 * retryCount: 0 means no automatic retry on failure, avoiding duplicate RPC quota consumption
 * timeout: 8000ms 超时时间，防止请求长时间挂起
 * timeout: 8000ms timeout to prevent requests from hanging indefinitely
 */
const rpcTransportOptions = {
  retryCount: 0,
  timeout: 8_000,
} as const;

// NEXT_PUBLIC_* must be referenced as static literals so Next.js can inline
// them at build time. Each chain falls back to its public default RPC.

/**
 * 以太坊主网 RPC URL
 * Ethereum Mainnet RPC URL
 */
const mainnetRpcUrl =
  process.env.NEXT_PUBLIC_MAINNET_RPC_URL?.trim() ||
  mainnet.rpcUrls.default.http[0];

/**
 * Arbitrum 主网 RPC URL
 * Arbitrum Mainnet RPC URL
 */
const arbitrumRpcUrl =
  process.env.NEXT_PUBLIC_ARBITRUM_RPC_URL?.trim() ||
  arbitrum.rpcUrls.default.http[0];

/**
 * Optimism 主网 RPC URL
 * Optimism Mainnet RPC URL
 */
const optimismRpcUrl =
  process.env.NEXT_PUBLIC_OPTIMISM_RPC_URL?.trim() ||
  optimism.rpcUrls.default.http[0];

/**
 * BNB Chain (BSC) 主网 RPC URL
 * BNB Chain (BSC) Mainnet RPC URL
 */
const bscRpcUrl =
  process.env.NEXT_PUBLIC_BNB_RPC_URL?.trim() || bsc.rpcUrls.default.http[0];

/**
 * Base 主网 RPC URL
 * Base Mainnet RPC URL
 */
const baseRpcUrl =
  process.env.NEXT_PUBLIC_BASE_RPC_URL?.trim() || base.rpcUrls.default.http[0];

/**
 * Polygon 主网 RPC URL
 * Polygon Mainnet RPC URL
 */
const polygonRpcUrl =
  process.env.NEXT_PUBLIC_POLYGON_RPC_URL?.trim() ||
  polygon.rpcUrls.default.http[0];

/**
 * Sepolia 测试网 RPC URL
 * Sepolia Testnet RPC URL
 */
const sepoliaRpcUrl =
  process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL?.trim() ||
  sepolia.rpcUrls.default.http[0];

/**
 * Wagmi 配置对象 — Web3 核心配置
 * Wagmi config object — core Web3 configuration
 *
 * 通过 RainbowKit 的 getDefaultConfig 函数创建完整的 Wagmi 配置，
 * 包含应用名称、链配置、RPC 传输、轮询间隔和钱包选项。
 * Creates complete Wagmi configuration via RainbowKit's getDefaultConfig function,
 * including application name, chain configuration, RPC transports, polling interval and wallet options.
 * 关键配置项：
 * Key configuration items:
 *  - pollingInterval: 60s 链上数据轮询间隔
 *    pollingInterval: 60s on-chain data polling interval
 *  - ssr: true 启用服务端渲染兼容模式
 *    ssr: true enable server-side rendering compatibility mode
 */
const config = getDefaultConfig({
  appName: "WalletOps Console",
  projectId: walletConnectProjectId ?? "walletconnect-disabled",
  chains: walletChains,
  transports: {
    [mainnet.id]: http(mainnetRpcUrl, rpcTransportOptions),
    [arbitrum.id]: http(arbitrumRpcUrl, rpcTransportOptions),
    [optimism.id]: http(optimismRpcUrl, rpcTransportOptions),
    [bsc.id]: http(bscRpcUrl, rpcTransportOptions),
    [base.id]: http(baseRpcUrl, rpcTransportOptions),
    [polygon.id]: http(polygonRpcUrl, rpcTransportOptions),
    [sepolia.id]: http(sepoliaRpcUrl, rpcTransportOptions),
  },
  pollingInterval: 60_000,
  wallets: walletConnectProjectId
    ? undefined
    : [
        {
          groupName: "Installed",
          wallets: [injectedWallet],
        },
      ],
  ssr: true,
});

/**
 * Providers — 全局 Provider 组合组件
 * Providers — global Provider composition component
 *
 * 将三个核心 Provider 按正确顺序嵌套组合：
 * Composes three core Providers nested in the correct order:
 *  1. WagmiProvider — 最外层，提供钱包连接和链交互 Hooks
 *     WagmiProvider — outermost layer, provides wallet connection and chain interaction hooks
 *  2. QueryClientProvider — 中间层，提供 React Query 数据缓存能力
 *     QueryClientProvider — middle layer, provides React Query data caching capabilities
 *  3. RainbowKitProvider — 最内层，提供钱包连接弹窗和 UI 组件
 *     RainbowKitProvider — innermost layer, provides wallet connection modal and UI components
 *
 * QueryClient 使用 useState + 工厂函数确保每个请求只创建一次实例，
 * 避免 SSR 水合不匹配问题。
 * QueryClient uses useState + factory function to ensure only one instance is created per request,
 * avoiding SSR hydration mismatch issues.
 *
 * @param children - 应用子组件树，所有页面和 UI 组件
 * @param children - application child component tree, all pages and UI components
 */
export function Providers({ children }: Readonly<{ children: React.ReactNode }>) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            staleTime: 30_000,
          },
        },
      }),
  );

  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider locale="en-US">{children}</RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
