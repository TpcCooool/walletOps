/**
 * 本地关注钱包名单模块 — 进程内内存存储的钱包关注列表
 * Local Watchlist Module — Wallet watchlist stored in-process in memory
 *
 * 该模块实现了一个简化版本的钱包关注列表，存储在 Node.js 进程的全局变量中，
 * 主要用于本地开发演示或未配置 Supabase 数据库时的 fallback。
 * This module implements a simplified wallet watchlist, stored in a Node.js process
 * global variable, mainly used for local development demos or as a fallback
 * when Supabase database is not configured.
 *
 * ⚠️ 注意：内存存储在进程重启/多实例部署（如 Vercel Serverless）时会丢失，
 * 生产环境应使用 Supabase 等持久化存储。
 * ⚠️ Note: Memory storage will be lost on process restart / multi-instance deployments
 * (e.g. Vercel Serverless). Production environments should use persistent storage
 * like Supabase.
 *
 * 主要功能：
 * Main features:
 *  1. listLocalWatchlist: 按添加时间倒序列出全部关注钱包
 *     listLocalWatchlist: List all watched wallets sorted by added time descending
 *  2. addLocalWatchlistWallet: 新增关注钱包（自动校验地址格式、防重复）
 *     addLocalWatchlistWallet: Add watched wallet (auto validate address format, prevent duplicates)
 *  3. deleteLocalWatchlistWallet: 按地址删除关注钱包
 *     deleteLocalWatchlistWallet: Delete watched wallet by address
 *  4. updateLocalWatchlistWallet: 按地址更新钱包标签
 *     updateLocalWatchlistWallet: Update wallet label by address
 */

import { getAddress } from "viem";

/**
 * 本地关注钱包条目类型定义 — 内存存储的单条记录结构
 * Local Watched Wallet Item Type Definition — Single record structure in memory storage
 *
 * @property address 钱包地址（经 viem getAddress 校验和格式化后的 checksum 地址）
 *                   Wallet address (checksum address validated and formatted by viem getAddress)
 * @property label   用户自定义的钱包标签/备注
 *                   User-defined wallet label/note
 * @property addedAt 添加时间戳（毫秒），用于排序和展示
 *                   Added timestamp (ms), used for sorting and display
 */
export type LocalWatchlistWallet = {
  address: string;
  label: string;
  addedAt: number;
};

/**
 * 全局变量声明扩展 — 将本地关注列表挂载到 Node.js globalThis
 * Global Variable Declaration Extension — Mount local watchlist to Node.js globalThis
 *
 * 使用 `__web3ContractDashboardLocalWatchlist` 作为唯一 key，避免与其他模块冲突。
 * Uses `__web3ContractDashboardLocalWatchlist` as the unique key to avoid conflicts
 * with other modules.
 */
declare global {
  var __web3ContractDashboardLocalWatchlist:
    | LocalWatchlistWallet[]
    | undefined;
}

/**
 * 获取（懒初始化）内存中的关注列表存储引用 — 内部工具函数
 * Get (lazy-initialized) watchlist storage reference in memory — Internal utility function
 *
 * 首次调用时若全局变量未定义，则初始化为空数组。
 * 直接返回数组的引用（而非副本），便于后续 CRUD 直接操作同一实例。
 * On first call if the global variable is undefined, initialize it to an empty array.
 * Returns the array reference directly (not a copy) so that subsequent CRUD operates
 * on the same instance.
 *
 * @returns 全局共享的 LocalWatchlistWallet 数组引用
 *          Globally shared LocalWatchlistWallet array reference
 */
function getLocalWatchlist() {
  globalThis.__web3ContractDashboardLocalWatchlist ??= [];
  return globalThis.__web3ContractDashboardLocalWatchlist;
}

/**
 * 列出全部关注钱包 — 按添加时间倒序（最新的在前）
 * List All Watched Wallets — Sorted by added time descending (newest first)
 *
 * 返回的是数组的浅拷贝（通过展开运算符），调用方修改返回值不会影响内部存储，
 * 但不会对 LocalWatchlistWallet 对象本身做深拷贝。
 * Returns a shallow copy of the array (via spread operator), so modifications to
 * the return value by the caller will not affect internal storage, but does not
 * deep-copy the LocalWatchlistWallet objects themselves.
 *
 * @returns 按 addedAt 降序排列的关注钱包数组（副本）
 *          Watched wallet array sorted by addedAt descending (copy)
 */
export function listLocalWatchlist() {
  return [...getLocalWatchlist()].sort((a, b) => b.addedAt - a.addedAt);
}

/**
 * 新增关注钱包 — 地址校验 + 去重 + 记录时间戳
 * Add Watched Wallet — Address validation + dedup + record timestamp
 *
 * 处理逻辑：
 * Processing logic:
 *  1. 使用 viem getAddress 校验并格式化地址为 checksum 格式（格式错误会抛异常）
 *     Use viem getAddress to validate and format address into checksum format (throws on invalid format)
 *  2. 不区分大小写检查地址是否已存在，已存在则返回 { duplicate: true }
 *     Case-insensitive check if address already exists; if so return { duplicate: true }
 *  3. 不存在则创建新记录、push 到数组、返回 { wallet }
 *     If not exists create new record, push to array, return { wallet }
 *
 * ⚠️ 调用方应处理 getAddress 可能抛出的非法地址错误。
 * ⚠️ Caller should handle possible invalid address errors thrown by getAddress.
 *
 * @param addressValue 用户输入的钱包地址字符串（任意大小写）
 *                     User-input wallet address string (any case)
 * @param label        用户为该钱包设定的标签/备注
 *                     User-assigned label/note for this wallet
 * @returns 新增成功返回 { wallet: LocalWatchlistWallet }；重复返回 { duplicate: true }
 *          On success return { wallet: LocalWatchlistWallet }; on duplicate return { duplicate: true }
 */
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

/**
 * 删除关注钱包 — 按地址过滤掉匹配项
 * Delete Watched Wallet — Remove matching item by address
 *
 * 使用不区分大小写的地址比较，删除后直接覆盖全局数组引用。
 * 如果地址不存在，无副作用，也不会报错。
 * Uses case-insensitive address comparison, overwrites the global array reference
 * after deletion. If address does not exist there is no side effect and no error.
 *
 * ⚠️ 调用方应处理 getAddress 可能抛出的非法地址错误。
 * ⚠️ Caller should handle possible invalid address errors thrown by getAddress.
 *
 * @param addressValue 要删除的钱包地址字符串
 *                     Wallet address string to delete
 */
export function deleteLocalWatchlistWallet(addressValue: string) {
  const address = getAddress(addressValue);
  const wallets = getLocalWatchlist();
  globalThis.__web3ContractDashboardLocalWatchlist = wallets.filter(
    (wallet) => wallet.address.toLowerCase() !== address.toLowerCase(),
  );
}

/**
 * 更新关注钱包标签 — 按地址查找并原地修改 label
 * Update Watched Wallet Label — Find by address and mutate label in place
 *
 * 处理逻辑：
 * Processing logic:
 *  1. 使用 viem getAddress 校验并格式化地址
 *     Use viem getAddress to validate and format address
 *  2. 不区分大小写在数组中查找对应记录
 *     Case-insensitively find the corresponding record in the array
 *  3. 找到 → 直接修改对象的 label 属性并返回该对象
 *     Found → directly modify the object's label property and return the object
 *  4. 未找到 → 返回 null
 *     Not found → return null
 *
 * ⚠️ 调用方应处理 getAddress 可能抛出的非法地址错误。
 * ⚠️ Caller should handle possible invalid address errors thrown by getAddress.
 *
 * @param addressValue 要更新的钱包地址字符串
 *                     Wallet address string to update
 * @param label        新的钱包标签内容
 *                     New wallet label content
 * @returns 更新成功返回修改后的 LocalWatchlistWallet 对象；未找到返回 null
 *          On success returns the modified LocalWatchlistWallet object; not found returns null
 */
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
