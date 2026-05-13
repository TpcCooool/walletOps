import { getAddress } from "viem";

export type LocalWatchlistWallet = {
  address: string;
  label: string;
  addedAt: number;
};

declare global {
  var __web3ContractDashboardLocalWatchlist:
    | LocalWatchlistWallet[]
    | undefined;
}

function getLocalWatchlist() {
  globalThis.__web3ContractDashboardLocalWatchlist ??= [];
  return globalThis.__web3ContractDashboardLocalWatchlist;
}

export function listLocalWatchlist() {
  return [...getLocalWatchlist()].sort((a, b) => b.addedAt - a.addedAt);
}

export function addLocalWatchlistWallet(addressValue: string, label: string) {
  const address = getAddress(addressValue);
  const wallets = getLocalWatchlist();
  const exists = wallets.some(
    (wallet) => wallet.address.toLowerCase() === address.toLowerCase(),
  );

  if (exists) {
    return { duplicate: true };
  }

  const wallet = {
    address,
    label,
    addedAt: Date.now(),
  };
  wallets.push(wallet);
  return { wallet };
}

export function deleteLocalWatchlistWallet(addressValue: string) {
  const address = getAddress(addressValue);
  const wallets = getLocalWatchlist();
  globalThis.__web3ContractDashboardLocalWatchlist = wallets.filter(
    (wallet) => wallet.address.toLowerCase() !== address.toLowerCase(),
  );
}

export function updateLocalWatchlistWallet(addressValue: string, label: string) {
  const address = getAddress(addressValue);
  const wallets = getLocalWatchlist();
  const wallet = wallets.find(
    (item) => item.address.toLowerCase() === address.toLowerCase(),
  );

  if (!wallet) {
    return null;
  }

  wallet.label = label;
  return wallet;
}
