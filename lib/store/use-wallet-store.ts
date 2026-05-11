import { create } from "zustand";
import { internalApi } from "@/lib/api/client";

export interface WatchedWallet {
  address: string;
  label: string;
  addedAt: number;
}

interface WalletStore {
  wallets: WatchedWallet[];
  isLoading: boolean;
  loadError: string;
  hasLoaded: boolean;
  clearWallets: () => void;
  loadWallets: () => Promise<void>;
  addWallet: (address: string, label: string) => Promise<boolean>;
  removeWallet: (address: string) => Promise<void>;
  updateWalletLabel: (address: string, label: string) => Promise<void>;
}

type WalletListResponse = {
  wallets: WatchedWallet[];
};

type WalletItemResponse = {
  wallet: WatchedWallet;
};

function normalizeErrorMessage(error: unknown, fallback: string) {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: string }).message);
  }
  return fallback;
}

export const useWalletStore = create<WalletStore>((set) => ({
  wallets: [],
  isLoading: false,
  loadError: "",
  hasLoaded: false,
  clearWallets: () => {
    set({
      wallets: [],
      isLoading: false,
      loadError: "",
      hasLoaded: false,
    });
  },
  loadWallets: async () => {
    set({ isLoading: true, loadError: "" });
    try {
      const payload = (await internalApi.get("/watchlist")) as WalletListResponse;
      set({
        wallets: payload.wallets,
        isLoading: false,
        hasLoaded: true,
      });
    } catch (error) {
      set({
        isLoading: false,
        loadError: normalizeErrorMessage(error, "Failed to load watchlist."),
        hasLoaded: true,
      });
    }
  },
  addWallet: async (address, label) => {
    try {
      const payload = (await internalApi.post("/watchlist", {
        address,
        label,
      })) as WalletItemResponse;
      set((state) => ({
        wallets: [...state.wallets, payload.wallet],
      }));
      return true;
    } catch (error) {
      set({
        loadError: normalizeErrorMessage(error, "Failed to add wallet."),
      });
      return false;
    }
  },
  removeWallet: async (address) => {
    try {
      await internalApi.delete(`/watchlist/${address}`);
      set((state) => ({
        wallets: state.wallets.filter(
          (wallet) => wallet.address.toLowerCase() !== address.toLowerCase(),
        ),
      }));
    } catch (error) {
      set({
        loadError: normalizeErrorMessage(error, "Failed to remove wallet."),
      });
    }
  },
  updateWalletLabel: async (address, label) => {
    try {
      const payload = (await internalApi.patch(`/watchlist/${address}`, {
        label,
      })) as WalletItemResponse;
      set((state) => ({
        wallets: state.wallets.map((wallet) =>
          wallet.address.toLowerCase() === address.toLowerCase()
            ? payload.wallet
            : wallet,
        ),
      }));
    } catch (error) {
      set({
        loadError: normalizeErrorMessage(error, "Failed to update wallet label."),
      });
    }
  },
}));
