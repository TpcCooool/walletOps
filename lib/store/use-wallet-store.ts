/**
 * 钱包关注列表 Zustand Store — 前端全局状态管理
 * Wallet Watchlist Zustand Store — Frontend global state management
 *
 * 该模块使用 Zustand 状态管理库封装了钱包关注列表（Watchlist）的全部前端交互逻辑，
 * 包括加载、新增、删除、修改标签等操作，所有状态变更会自动同步调用后端 /api/watchlist 接口。
 * This module uses the Zustand state management library to encapsulate all frontend
 * interaction logic for the wallet watchlist, including load, add, delete, and relabel
 * operations. All state mutations automatically sync with the backend /api/watchlist endpoints.
 *
 * 设计要点：
 * Design highlights:
 *  - 使用 internalApi 客户端，确保请求路径和错误格式统一
 *    Uses internalApi client to ensure unified request paths and error formats
 *  - 乐观更新：API 调用成功后才将数据写入 store，失败时仅设置 loadError
 *    Not-optimistic update: writes to store only after API success, only sets loadError on failure
 *  - hasLoaded 标志位：避免重复发起初始加载请求
 *    hasLoaded flag: avoids triggering redundant initial load requests
 *  - 错误信息统一走 normalizeErrorMessage 规范化
 *    All error messages go through normalizeErrorMessage normalization
 *
 * 主要功能：
 * Main features:
 *  1. loadWallets: 从后端拉取全量关注钱包列表
 *     loadWallets: Fetch full watched wallet list from backend
 *  2. addWallet: 新增关注钱包（POST /api/watchlist）
 *     addWallet: Add watched wallet (POST /api/watchlist)
 *  3. removeWallet: 按地址删除关注钱包（DELETE /api/watchlist/:address）
 *     removeWallet: Delete watched wallet by address (DELETE /api/watchlist/:address)
 *  4. updateWalletLabel: 更新钱包标签（PATCH /api/watchlist/:address）
 *     updateWalletLabel: Update wallet label (PATCH /api/watchlist/:address)
 *  5. clearWallets: 清空本地 store 状态（用于退出登录等场景）
 *     clearWallets: Clear local store state (used for scenarios like logout)
 */

import { create } from "zustand";
import { internalApi } from "@/lib/api/client";

/**
 * 关注钱包条目接口 — 前端展示所需的单条钱包数据结构
 * Watched Wallet Item Interface — Single wallet data structure needed for frontend display
 *
 * @property address 钱包地址（checksum 格式）
 *                   Wallet address (checksum format)
 * @property label   用户设置的钱包标签/备注
 *                   User-configured wallet label/note
 * @property addedAt 添加时间戳（毫秒），用于排序和展示
 *                   Added timestamp (ms), used for sorting and display
 */
export interface WatchedWallet {
  address: string;
  label: string;
  addedAt: number;
}

/**
 * WalletStore Zustand 状态接口 — 完整的状态 + action 定义
 * WalletStore Zustand State Interface — Complete state + action definition
 *
 * @property wallets           当前已加载的关注钱包数组
 *                             Currently loaded watched wallet array
 * @property isLoading         是否处于加载中状态（用于显示 loading spinner）
 *                             Whether currently in loading state (for showing loading spinner)
 * @property loadError         最近一次操作的错误提示文案（空字符串 = 无错误）
 *                             Most recent operation error message text (empty string = no error)
 * @property hasLoaded         是否已完成首次数据加载（用于避免重复请求）
 *                             Whether initial data load has completed (to avoid duplicate requests)
 * @property clearWallets      Action：清空本地 store 的全部钱包及相关状态
 *                             Action: Clear all wallets and related state from local store
 * @property loadWallets       Action：异步从后端拉取最新钱包列表并写入 store
 *                             Action: Asynchronously fetch latest wallet list from backend and write to store
 * @property addWallet         Action：异步新增钱包到关注列表，成功后写入 store
 *                             Action: Asynchronously add wallet to watchlist, write to store on success
 * @property removeWallet      Action：异步按地址删除关注钱包，成功后从 store 移除
 *                             Action: Asynchronously delete watched wallet by address, remove from store on success
 * @property updateWalletLabel Action：异步更新钱包标签，成功后更新 store 对应项
 *                             Action: Asynchronously update wallet label, update corresponding store item on success
 */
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

/**
 * 关注列表 API 响应类型（列表接口）— 后端 GET /api/watchlist 返回体结构
 * Watchlist API Response Type (List Endpoint) — Backend GET /api/watchlist response body structure
 */
type WalletListResponse = {
  wallets: WatchedWallet[];
};

/**
 * 关注列表 API 响应类型（单项操作接口）— 后端 POST/PATCH 返回体结构
 * Watchlist API Response Type (Single-Item Endpoint) — Backend POST/PATCH response body structure
 */
type WalletItemResponse = {
  wallet: WatchedWallet;
};

/**
 * 规范化错误信息提取 — 内部工具函数
 * Normalize Error Message Extraction — Internal utility function
 *
 * 从任意类型的异常对象中安全地提取 message 字符串，
 * 如果无法提取则使用调用方提供的 fallback 文案。
 * Safely extracts the message string from any type of exception object,
 * or uses the caller-provided fallback text if extraction is not possible.
 *
 * @param error    捕获到的异常对象（任意类型，可能为 undefined / 非 Error 对象）
 *                 Caught exception object (any type, may be undefined / non-Error object)
 * @param fallback 无法提取到有效 message 时使用的兜底默认文案
 *                 Fallback default text when a valid message cannot be extracted
 * @returns 最终用于显示的错误信息字符串
 *          Final error message string for display
 */
function normalizeErrorMessage(error: unknown, fallback: string) {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: string }).message);
  }
  return fallback;
}

/**
 * useWalletStore Zustand Hook — 钱包关注列表的全局状态容器
 * useWalletStore Zustand Hook — Global state container for wallet watchlist
 *
 * 使用示例：
 * Usage example:
 * ```ts
 * const { wallets, isLoading, loadWallets } = useWalletStore();
 * useEffect(() => { loadWallets(); }, [loadWallets]);
 * ```
 *
 * 所有异步 action 都会在成功时更新 store，失败时仅更新 loadError，
 * 调用方可以通过返回值（addWallet 返回 boolean）或 loadError 字段判断操作结果。
 * All async actions update the store on success and only update loadError on failure.
 * The caller can judge the operation result via return values (addWallet returns boolean)
 * or the loadError field.
 */
export const useWalletStore = create<WalletStore>((set) => ({
  wallets: [],
  isLoading: false,
  loadError: "",
  hasLoaded: false,

  /**
   * 清空本地 store 全部状态 — 重置为初始值
   * Clear All Local Store State — Reset to initial values
   *
   * 典型场景：用户退出登录后清空缓存的数据，避免下一个用户看到旧数据。
   * Typical scenario: clear cached data after user logout to prevent next user from seeing stale data.
   */
  clearWallets: () => {
    set({
      wallets: [],
      isLoading: false,
      loadError: "",
      hasLoaded: false,
    });
  },

  /**
   * 异步加载钱包列表 — GET /api/watchlist
   * Async Load Wallet List — GET /api/watchlist
   *
   * 成功时将 wallets、hasLoaded 写入 store；失败时写入 loadError。
   * 无论成功失败都会将 isLoading 重置为 false。
   * On success writes wallets and hasLoaded to store; on failure writes loadError.
   * Resets isLoading to false regardless of success or failure.
   */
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

  /**
   * 异步新增关注钱包 — POST /api/watchlist
   * Async Add Watched Wallet — POST /api/watchlist
   *
   * 请求体为 { address, label }。成功时将新 wallet append 到 wallets 数组末尾。
   * Request body is { address, label }. On success appends the new wallet to end of wallets array.
   *
   * @param address 要添加的钱包地址（客户端发送前应已完成基本格式校验）
   *                Wallet address to add (client should perform basic format validation before sending)
   * @param label   用户为该钱包设定的标签
   *                User-assigned label for this wallet
   * @returns true = 新增成功；false = 新增失败（错误详情写入 loadError）
   *          true = add succeeded; false = add failed (error details written to loadError)
   */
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

  /**
   * 异步删除关注钱包 — DELETE /api/watchlist/:address
   * Async Delete Watched Wallet — DELETE /api/watchlist/:address
   *
   * 成功时从本地 wallets 数组中过滤掉对应地址的记录（大小写不敏感）。
   * On success removes the record with the matching address from the local wallets array
   * (case-insensitive).
   *
   * @param address 要删除的钱包地址
   *                Wallet address to delete
   */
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

  /**
   * 异步更新钱包标签 — PATCH /api/watchlist/:address
   * Async Update Wallet Label — PATCH /api/watchlist/:address
   *
   * 请求体为 { label }。成功后将返回的完整 wallet 对象替换掉本地对应条目。
   * Request body is { label }. On success replaces the corresponding local entry with
   * the returned complete wallet object.
   *
   * @param address 要更新标签的钱包地址
   *                Wallet address whose label to update
   * @param label   新的标签内容
   *                New label content
   */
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
