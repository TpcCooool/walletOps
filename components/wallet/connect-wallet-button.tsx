"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useIsClient } from "@/hooks/use-is-client";

export function ConnectWalletButton() {
  const isClient = useIsClient();

  if (!isClient) {
    return (
      <div className="h-10 w-36 rounded-md border border-black/10 bg-black/[0.04] dark:border-white/10 dark:bg-white/[0.06]" />
    );
  }

  return <ConnectButton />;
}
