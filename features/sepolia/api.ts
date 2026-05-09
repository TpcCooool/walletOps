import type {
  ContractSnapshot,
  EventLog,
  NetworkSnapshot,
  WalletSnapshot,
  WalletTransactionsSnapshot,
} from "@/features/sepolia/types";

async function getJson<T extends object>(url: string): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
  });
  const payload = (await response.json()) as T | { error?: string };

  if (!response.ok) {
    throw new Error(
      "error" in payload && payload.error ? payload.error : "Request failed",
    );
  }

  return payload as T;
}

export function getNetworkSnapshot() {
  return getJson<NetworkSnapshot>("/api/sepolia/network");
}

export function getWalletSnapshot(address: string) {
  return getJson<WalletSnapshot>(`/api/sepolia/wallet/${address}`);
}

export function getWalletTransactions(address: string) {
  return getJson<WalletTransactionsSnapshot>(
    `/api/sepolia/wallet/${address}/transactions`,
  );
}

export function getContractSnapshot(address: string, chainId = 1) {
  return getJson<ContractSnapshot>(`/api/chains/${chainId}/contracts/${address}`);
}

export function getEventLogs({
  address,
  fromBlock,
  toBlock,
}: {
  address?: string;
  fromBlock?: string;
  toBlock?: string;
}) {
  const params = new URLSearchParams();

  if (address) {
    params.set("address", address);
  }

  if (fromBlock) {
    params.set("fromBlock", fromBlock);
  }

  if (toBlock) {
    params.set("toBlock", toBlock);
  }

  return getJson<{
    chainId: number;
    fromBlock: string;
    toBlock: string;
    count: number;
    logs: EventLog[];
  }>(`/api/sepolia/events?${params.toString()}`);
}
