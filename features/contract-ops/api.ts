import type {
  ContractSnapshot,
  EventLog,
  NetworkSnapshot,
  WalletSnapshot,
  WalletTransactionsSnapshot,
} from "@/features/contract-ops/types";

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

export function getNetworkSnapshot(chainId: string | number) {
  return getJson<NetworkSnapshot>(`/api/chains/${chainId}/network`);
}

export function getWalletSnapshot(address: string, chainId: string | number) {
  return getJson<WalletSnapshot>(`/api/chains/${chainId}/wallet/${address}`);
}

export function getWalletTransactions(
  address: string,
  chainId: string | number,
) {
  return getJson<WalletTransactionsSnapshot>(
    `/api/chains/${chainId}/wallet/${address}/transactions`,
  );
}

export function getContractSnapshot(address: string, chainId: string | number) {
  return getJson<ContractSnapshot>(
    `/api/chains/${chainId}/contracts/${address}`,
  );
}

export function getEventLogs({
  address,
  fromBlock,
  toBlock,
  chainId,
}: {
  address?: string;
  fromBlock?: string;
  toBlock?: string;
  chainId: string | number;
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
  }>(`/api/chains/${chainId}/events?${params.toString()}`);
}
