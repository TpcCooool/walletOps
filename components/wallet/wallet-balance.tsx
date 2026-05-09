"use client";

import { useBalance, useChainId } from "wagmi";
import { formatEther } from "viem";
import { getNativeCurrencySymbolByChainId } from "@/lib/chains";

export function WalletBalance({ address }: { address: `0x${string}` }) {
  const chainId = useChainId();
  const nativeSymbol = getNativeCurrencySymbolByChainId(chainId);
  const { data, isError, isLoading } = useBalance({
    address,
  });

  if (isLoading) return <span className="animate-pulse text-muted-foreground">Loading...</span>;
  if (isError) return <span className="text-red-500">Error</span>;

  return (
    <span>
      {data
        ? `${Number(formatEther(data.value)).toFixed(4)} ${data.symbol}`
        : `0.0000 ${nativeSymbol}`}
    </span>
  );
}
