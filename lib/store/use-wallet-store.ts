import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface WatchedWallet {
  address: string;
  label: string;
  addedAt: number;
}

interface WalletStore {
  wallets: WatchedWallet[];
  addWallet: (address: string, label: string) => void;
  removeWallet: (address: string) => void;
  updateWalletLabel: (address: string, label: string) => void;
}

export const useWalletStore = create<WalletStore>()(
  persist(
    (set) => ({
      wallets: [],
      addWallet: (address, label) =>
        set((state) => {
          if (state.wallets.find((w) => w.address.toLowerCase() === address.toLowerCase())) {
            return state; // Already exists
          }
          return {
            wallets: [...state.wallets, { address, label, addedAt: Date.now() }],
          };
        }),
      removeWallet: (address) =>
        set((state) => ({
          wallets: state.wallets.filter((w) => w.address.toLowerCase() !== address.toLowerCase()),
        })),
      updateWalletLabel: (address, label) =>
        set((state) => ({
          wallets: state.wallets.map((w) =>
            w.address.toLowerCase() === address.toLowerCase() ? { ...w, label } : w
          ),
        })),
    }),
    {
      name: 'walletops-watchlist',
    }
  )
);
