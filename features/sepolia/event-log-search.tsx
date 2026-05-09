"use client";

import { FormEvent, useState } from "react";
import { isAddress } from "viem";
import { useChainId } from "wagmi";
import { getEventLogs } from "@/features/sepolia/api";
import type { EventLog } from "@/features/sepolia/types";
import { shortAddress } from "@/lib/format";

export function EventLogSearch() {
  const chainId = useChainId();
  const [address, setAddress] = useState("");
  const [fromBlock, setFromBlock] = useState("");
  const [toBlock, setToBlock] = useState("");
  const [logs, setLogs] = useState<EventLog[]>([]);
  const [range, setRange] = useState<{ fromBlock: string; toBlock: string }>();
  const [error, setError] = useState<string>();
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);

    const trimmedAddress = address.trim();

    if (!trimmedAddress) {
      setLogs([]);
      setError("Enter a contract address before loading logs.");
      return;
    }

    if (!isAddress(trimmedAddress)) {
      setLogs([]);
      setError("Enter a valid Ethereum contract address.");
      return;
    }

    setIsLoading(true);

    try {
      const result = await getEventLogs({
        address: trimmedAddress,
        fromBlock: fromBlock || undefined,
        toBlock: toBlock || undefined,
        chainId,
      });

      setLogs(result.logs);
      setRange({
        fromBlock: result.fromBlock,
        toBlock: result.toBlock,
      });
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load events",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <section className="space-y-5 rounded-lg border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
      <form onSubmit={handleSubmit} className="grid gap-3 xl:grid-cols-4">
        <input
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="Contract address"
          className="min-h-11 rounded-md border border-black/10 bg-transparent px-3 font-mono text-sm outline-none transition focus:border-[#1d4ed8] dark:border-white/10 xl:col-span-2"
        />
        <input
          value={fromBlock}
          onChange={(event) => setFromBlock(event.target.value)}
          placeholder="From block"
          inputMode="numeric"
          className="min-h-11 rounded-md border border-black/10 bg-transparent px-3 text-sm outline-none transition focus:border-[#1d4ed8] dark:border-white/10"
        />
        <input
          value={toBlock}
          onChange={(event) => setToBlock(event.target.value)}
          placeholder="To block"
          inputMode="numeric"
          className="min-h-11 rounded-md border border-black/10 bg-transparent px-3 text-sm outline-none transition focus:border-[#1d4ed8] dark:border-white/10"
        />
        <button
          type="submit"
          disabled={isLoading}
          className="rounded-md bg-[#1d4ed8] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1e40af] disabled:cursor-not-allowed disabled:opacity-60 xl:col-span-4"
        >
          {isLoading ? "Loading events..." : "Load logs"}
        </button>
      </form>

      {range ? (
        <p className="text-sm text-foreground/60">
          Showing {logs.length} logs from block {range.fromBlock} to{" "}
          {range.toBlock}.
        </p>
      ) : null}

      {error ? (
        <p className="break-words rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-200">
          {error}
        </p>
      ) : null}

      <div className="divide-y divide-black/10 overflow-hidden rounded-md border border-black/10 dark:divide-white/10 dark:border-white/10">
        {logs.length === 0 ? (
          <p className="px-4 py-6 text-sm text-foreground/60">
            No logs loaded yet.
          </p>
        ) : (
          logs.map((log) => (
            <div
              key={`${log.transactionHash}-${log.logIndex}`}
              className="space-y-2 px-4 py-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-sm">{shortAddress(log.address)}</p>
                <p className="text-sm text-foreground/60">
                  Block {log.blockNumber}
                </p>
              </div>
              <p className="break-all font-mono text-xs text-foreground/60">
                Tx {log.transactionHash}
              </p>
              <p className="break-all font-mono text-xs text-foreground/60">
                Topic0 {log.topics[0] ?? "none"}
              </p>
              {log.explorerUrl ? (
                <a
                  href={log.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex text-sm font-medium text-[#1d4ed8]"
                >
                  Open transaction
                </a>
              ) : null}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
