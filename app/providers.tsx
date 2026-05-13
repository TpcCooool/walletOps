"use client";

import "@rainbow-me/rainbowkit/styles.css";

import { RainbowKitProvider, getDefaultConfig } from "@rainbow-me/rainbowkit";
import { injectedWallet } from "@rainbow-me/rainbowkit/wallets";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { WagmiProvider, http } from "wagmi";
import { mainnet, sepolia } from "wagmi/chains";

const walletConnectProjectId =
  process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim();
const walletChains = [
  mainnet,
  sepolia,
] as const;
const rpcTransportOptions = {
  retryCount: 0,
  timeout: 8_000,
} as const;

const mainnetRpcUrl =
  process.env.NEXT_PUBLIC_MAINNET_RPC_URL?.trim() ||
  mainnet.rpcUrls.default.http[0];
const sepoliaRpcUrl =
  process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL?.trim() ||
  sepolia.rpcUrls.default.http[0];

const config = getDefaultConfig({
  appName: "WalletOps Console",
  projectId: walletConnectProjectId ?? "walletconnect-disabled",
  chains: walletChains,
  transports: {
    [mainnet.id]: http(mainnetRpcUrl, rpcTransportOptions),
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
        <RainbowKitProvider>{children}</RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
