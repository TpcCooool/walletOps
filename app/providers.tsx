"use client";

import "@rainbow-me/rainbowkit/styles.css";

import { RainbowKitProvider, getDefaultConfig } from "@rainbow-me/rainbowkit";
import { injectedWallet } from "@rainbow-me/rainbowkit/wallets";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { WagmiProvider, http } from "wagmi";
import { mainnet, sepolia } from "wagmi/chains";
import { useIsClient } from "@/hooks/use-is-client";

const walletConnectProjectId =
  process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim();
const sepoliaRpcUrl = process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL?.trim();
const mainnetRpcUrl = process.env.NEXT_PUBLIC_MAINNET_RPC_URL?.trim() || "https://eth.llamarpc.com"; // Fallback to a reliable public RPC
const walletChains = [mainnet, sepolia] as const;

export function Providers({ children }: Readonly<{ children: React.ReactNode }>) {
  const isClient = useIsClient();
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
  const config = useMemo(() => {
    if (!isClient) {
      return null;
    }

    return getDefaultConfig({
      appName: "WalletOps Console",
      projectId: walletConnectProjectId ?? "walletconnect-disabled",
      chains: walletChains,
      transports: {
        [mainnet.id]: http(mainnetRpcUrl),
        [sepolia.id]: http(sepoliaRpcUrl),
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
