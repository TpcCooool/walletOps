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

const walletConnectProjectId =
  process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim();
const walletChains = [
  mainnet,
  arbitrum,
  optimism,
  bsc,
  base,
  polygon,
  sepolia,
] as const;
const rpcTransportOptions = {
  retryCount: 0,
  timeout: 8_000,
} as const;

// NEXT_PUBLIC_* must be referenced as static literals so Next.js can inline
// them at build time. Each chain falls back to its public default RPC.
const mainnetRpcUrl =
  process.env.NEXT_PUBLIC_MAINNET_RPC_URL?.trim() ||
  mainnet.rpcUrls.default.http[0];
const arbitrumRpcUrl =
  process.env.NEXT_PUBLIC_ARBITRUM_RPC_URL?.trim() ||
  arbitrum.rpcUrls.default.http[0];
const optimismRpcUrl =
  process.env.NEXT_PUBLIC_OPTIMISM_RPC_URL?.trim() ||
  optimism.rpcUrls.default.http[0];
const bscRpcUrl =
  process.env.NEXT_PUBLIC_BNB_RPC_URL?.trim() || bsc.rpcUrls.default.http[0];
const baseRpcUrl =
  process.env.NEXT_PUBLIC_BASE_RPC_URL?.trim() || base.rpcUrls.default.http[0];
const polygonRpcUrl =
  process.env.NEXT_PUBLIC_POLYGON_RPC_URL?.trim() ||
  polygon.rpcUrls.default.http[0];
const sepoliaRpcUrl =
  process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL?.trim() ||
  sepolia.rpcUrls.default.http[0];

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
