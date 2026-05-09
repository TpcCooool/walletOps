"use client";

import "@rainbow-me/rainbowkit/styles.css";

import { RainbowKitProvider, getDefaultConfig } from "@rainbow-me/rainbowkit";
import { injectedWallet } from "@rainbow-me/rainbowkit/wallets";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { WagmiProvider, http } from "wagmi";
import { arbitrum, base, mainnet, sepolia } from "wagmi/chains";

const walletConnectProjectId =
  process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim();
const sepoliaRpcUrl =
  process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL?.trim() || sepolia.rpcUrls.default.http[0];
const mainnetRpcUrl =
  process.env.NEXT_PUBLIC_MAINNET_RPC_URL?.trim() || mainnet.rpcUrls.default.http[0];
const baseRpcUrl =
  process.env.NEXT_PUBLIC_BASE_RPC_URL?.trim() || base.rpcUrls.default.http[0];
const arbitrumRpcUrl =
  process.env.NEXT_PUBLIC_ARBITRUM_RPC_URL?.trim() || arbitrum.rpcUrls.default.http[0];
const walletChains = [mainnet, sepolia, base, arbitrum] as const;

const config = getDefaultConfig({
  appName: "WalletOps Console",
  projectId: walletConnectProjectId ?? "walletconnect-disabled",
  chains: walletChains,
  transports: {
    [mainnet.id]: http(mainnetRpcUrl),
    [sepolia.id]: http(sepoliaRpcUrl),
    [base.id]: http(baseRpcUrl),
    [arbitrum.id]: http(arbitrumRpcUrl),
  },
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
