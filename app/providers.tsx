"use client";

import "@rainbow-me/rainbowkit/styles.css";

import { RainbowKitProvider, getDefaultConfig } from "@rainbow-me/rainbowkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { WagmiProvider } from "wagmi";
import {
  arbitrum,
  arbitrumSepolia,
  base,
  baseSepolia,
  mainnet,
  optimism,
  optimismSepolia,
  polygon,
  polygonAmoy,
  sepolia,
} from "wagmi/chains";
import { useIsClient } from "@/hooks/use-is-client";

export function Providers({ children }: Readonly<{ children: React.ReactNode }>) {
  const isClient = useIsClient();
  const [queryClient] = useState(() => new QueryClient());
  const config = useMemo(() => {
    if (!isClient) {
      return null;
    }

    return getDefaultConfig({
      appName: "Web3 Contract Dashboard",
      projectId:
        process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "demo-project-id",
      chains: [
        mainnet,
        polygon,
        optimism,
        arbitrum,
        base,
        sepolia,
        polygonAmoy,
        optimismSepolia,
        arbitrumSepolia,
        baseSepolia,
      ],
      ssr: true,
    });
  }, [isClient]);

  if (!config) {
    return <>{children}</>;
  }

  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider>{children}</RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
