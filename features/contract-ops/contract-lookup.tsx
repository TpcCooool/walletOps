"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { FileSearch, ShieldCheck } from "lucide-react";
import { isAddress } from "viem";
import { useChainId } from "wagmi";
import { arbitrum, base, mainnet, sepolia } from "wagmi/chains";
import { DataCard } from "@/components/ui/data-card";
import { getContractSnapshot } from "@/features/contract-ops/api";
import type { ContractSnapshot } from "@/features/contract-ops/types";

const lookupChains = {
  [mainnet.id]: mainnet,
  [sepolia.id]: sepolia,
  [base.id]: base,
  [arbitrum.id]: arbitrum,
} as const;

function getLookupChain(chainId: number) {
  return lookupChains[chainId as keyof typeof lookupChains] ?? mainnet;
}

export function ContractLookup() {
  const connectedChainId = useChainId();
  const lookupChain = getLookupChain(connectedChainId);
  const [address, setAddress] = useState("");
  const [contract, setContract] = useState<ContractSnapshot>();
  const [error, setError] = useState<string>();
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);

    if (!isAddress(address)) {
      setContract(undefined);
      setError("Enter a valid Ethereum contract address.");
      return;
    }

    setIsLoading(true);

    try {
      const snapshot = await getContractSnapshot(address, lookupChain.id);
      setContract(snapshot);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load contract",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <section className="space-y-5 rounded-lg border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-black/10 bg-black/[0.02] p-4 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex items-center gap-2 text-sm font-medium">
            <FileSearch className="h-4 w-4 text-[#1d4ed8]" />
            Lookup Scope
          </div>
          <p className="mt-2 text-sm text-foreground/65">
            Current implementation queries {lookupChain.name} live RPC data based on your selected wallet network. It is ideal for contract verification and nonce checks.
          </p>
        </div>
        <div className="rounded-lg border border-black/10 bg-black/[0.02] p-4 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex items-center gap-2 text-sm font-medium">
            <ShieldCheck className="h-4 w-4 text-[#1d4ed8]" />
            What You Get
          </div>
          <p className="mt-2 text-sm text-foreground/65">
            Bytecode presence, native balance, nonce, and direct explorer access for a fast contract ops workflow.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid gap-3 lg:grid-cols-[1fr_auto]"
      >
        <input
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder={`0x contract address on ${lookupChain.name}`}
          className="min-h-11 rounded-md border border-black/10 bg-transparent px-3 font-mono text-sm outline-none transition focus:border-[#1d4ed8] dark:border-white/10"
        />
        <button
          type="submit"
          disabled={isLoading}
          className="rounded-md bg-[#1d4ed8] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1e40af] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoading ? "Checking..." : "Check contract"}
        </button>
      </form>

      {error ? (
        <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-200">
          {error}
        </p>
      ) : null}

      {contract ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <DataCard label="Network" value={contract.network} />
            <DataCard
              label="Bytecode"
              value={contract.hasBytecode ? "Found" : "Not found"}
              helper={`${contract.bytecodeSize} bytes`}
            />
            <DataCard
              label="Balance"
              value={`${Number(contract.balanceEth).toFixed(6)} ${contract.nativeCurrency}`}
            />
            <DataCard
              label="Nonce"
              value={contract.transactionCount.toString()}
              helper="Current transaction count"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/dashboard/contracts/${contract.address}?chainId=${contract.chainId}`}
              className="rounded-md border border-black/10 px-4 py-2 text-sm font-medium transition hover:bg-black/[0.04] dark:border-white/10 dark:hover:bg-white/[0.06]"
            >
              Open detail
            </Link>
            <a
              href={contract.explorerUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-md border border-black/10 px-4 py-2 text-sm font-medium transition hover:bg-black/[0.04] dark:border-white/10 dark:hover:bg-white/[0.06]"
            >
              Open Explorer
            </a>
          </div>
        </div>
      ) : null}
    </section>
  );
}
