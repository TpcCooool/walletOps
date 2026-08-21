/**
 * 支持链配置模块 — 支持的区块链网络元数据与工具函数
 * Supported Chains Config Module — Supported blockchain network metadata and utility functions
 *
 * 该模块集中定义了仪表盘支持的所有区块链网络（主网 + 测试网），
 * 并提供了根据 chainId 查找链信息、生成区块浏览器交易链接、获取原生代币符号等工具方法。
 * This module centrally defines all blockchain networks (mainnets + testnets)
 * supported by the dashboard, and provides utility methods for looking up chain
 * info by chainId, generating block explorer transaction links, getting native
 * currency symbols, and more.
 *
 * 涵盖链：Ethereum、Polygon、Optimism、Arbitrum、Base、BNB Smart Chain
 * 以及对应的 6 条测试网（Sepolia、Polygon Amoy 等）。
 * Covers chains: Ethereum, Polygon, Optimism, Arbitrum, Base, BNB Smart Chain
 * plus their corresponding 6 testnets (Sepolia, Polygon Amoy, etc.).
 */

/**
 * 支持的链数据结构类型定义 — 单条链的完整元数据
 * Supported Chain Data Structure Type Definition — Complete metadata for a single chain
 *
 * @property id                    EIP-155 链 ID，例如 1 = Ethereum 主网
 *                                  EIP-155 chain ID, e.g. 1 = Ethereum Mainnet
 * @property name                  链的显示名称（英文）
 *                                  Display name of the chain (English)
 * @property type                  链类型，主网 "mainnet" 或测试网 "testnet"
 *                                  Chain type, mainnet "mainnet" or testnet "testnet"
 * @property explorerUrl           区块浏览器基础 URL（无末尾斜杠）
 *                                  Block explorer base URL (no trailing slash)
 * @property nativeCurrencySymbol  链上原生代币符号（如 ETH / POL / BNB）
 *                                  On-chain native currency symbol (e.g. ETH / POL / BNB)
 * @property faucetUrl             可选，测试网水龙头 URL（主网此字段不存在）
 *                                  Optional, testnet faucet URL (not present on mainnets)
 */
export type SupportedChain = {
  id: number;
  name: string;
  type: "mainnet" | "testnet";
  explorerUrl: string;
  nativeCurrencySymbol: string;
  faucetUrl?: string;
};

/**
 * 全部支持的链列表常量 — 主网 + 测试网共计 12 条
 * All Supported Chains List Constant — Mainnets + testnets total 12 entries
 *
 * 使用 `as const` 保证类型推断为字面量元组（只读，内容不可被外部修改）。
 * Uses `as const` to ensure type inference as a literal tuple (read-only,
 * contents cannot be modified externally).
 *
 * 主网顺序：Ethereum → Polygon → Optimism → Arbitrum → Base → BSC
 * 测试网顺序与主网一一对应：Sepolia → Amoy → Optimism Sepolia → Arbitrum Sepolia
 *                            → Base Sepolia → BSC Testnet
 * Mainnet order: Ethereum → Polygon → Optimism → Arbitrum → Base → BSC
 * Testnet order corresponds to mainnets: Sepolia → Amoy → Optimism Sepolia
 *                                        → Arbitrum Sepolia → Base Sepolia → BSC Testnet
 */
export const supportedChains = [
  {
    id: 1,
    name: "Ethereum",
    type: "mainnet",
    explorerUrl: "https://etherscan.io",
    nativeCurrencySymbol: "ETH",
  },
  {
    id: 137,
    name: "Polygon",
    type: "mainnet",
    explorerUrl: "https://polygonscan.com",
    nativeCurrencySymbol: "POL",
  },
  {
    id: 10,
    name: "Optimism",
    type: "mainnet",
    explorerUrl: "https://optimistic.etherscan.io",
    nativeCurrencySymbol: "ETH",
  },
  {
    id: 42161,
    name: "Arbitrum",
    type: "mainnet",
    explorerUrl: "https://arbiscan.io",
    nativeCurrencySymbol: "ETH",
  },
  {
    id: 8453,
    name: "Base",
    type: "mainnet",
    explorerUrl: "https://basescan.org",
    nativeCurrencySymbol: "ETH",
  },
  {
    id: 56,
    name: "BNB Smart Chain",
    type: "mainnet",
    explorerUrl: "https://bscscan.com",
    nativeCurrencySymbol: "BNB",
  },
  {
    id: 11155111,
    name: "Sepolia",
    type: "testnet",
    explorerUrl: "https://sepolia.etherscan.io",
    nativeCurrencySymbol: "ETH",
    faucetUrl: "https://www.alchemy.com/faucets/ethereum-sepolia",
  },
  {
    id: 80002,
    name: "Polygon Amoy",
    type: "testnet",
    explorerUrl: "https://amoy.polygonscan.com",
    nativeCurrencySymbol: "POL",
    faucetUrl: "https://faucet.polygon.technology",
  },
  {
    id: 11155420,
    name: "Optimism Sepolia",
    type: "testnet",
    explorerUrl: "https://sepolia-optimism.etherscan.io",
    nativeCurrencySymbol: "ETH",
    faucetUrl: "https://www.alchemy.com/faucets/optimism-sepolia",
  },
  {
    id: 421614,
    name: "Arbitrum Sepolia",
    type: "testnet",
    explorerUrl: "https://sepolia.arbiscan.io",
    nativeCurrencySymbol: "ETH",
    faucetUrl: "https://www.alchemy.com/faucets/arbitrum-sepolia",
  },
  {
    id: 84532,
    name: "Base Sepolia",
    type: "testnet",
    explorerUrl: "https://sepolia.basescan.org",
    nativeCurrencySymbol: "ETH",
    faucetUrl: "https://portal.cdp.coinbase.com/products/faucet",
  },
  {
    id: 97,
    name: "BNB Smart Chain Testnet",
    type: "testnet",
    explorerUrl: "https://testnet.bscscan.com",
    nativeCurrencySymbol: "tBNB",
    faucetUrl: "https://www.bnbchain.org/en/testnet-faucet",
  },
] as const;

/**
 * 仅包含主网的链列表 — 从 supportedChains 派生
 * Mainnet-Only Chain List — Derived from supportedChains
 *
 * 通过 type === "mainnet" 过滤得到，适合「仅展示主网」的 UI 场景。
 * Obtained by filtering type === "mainnet", suitable for UI scenarios that
 * "display mainnets only".
 */
export const mainnetChains = supportedChains.filter(
  (chain) => chain.type === "mainnet",
);

/**
 * 仅包含测试网的链列表 — 从 supportedChains 派生
 * Testnet-Only Chain List — Derived from supportedChains
 *
 * 通过 type === "testnet" 过滤得到，适合「仅展示测试网 / 领取测试币」的 UI 场景。
 * Obtained by filtering type === "testnet", suitable for UI scenarios that
 * "display testnets only / claim test tokens".
 */
export const testnetChains = supportedChains.filter(
  (chain) => chain.type === "testnet",
);

/**
 * 根据 chainId 查找对应链信息 — 精确匹配
 * Lookup Chain Info by ChainId — Exact match
 *
 * 未找到时返回 undefined，调用方需做兜底处理（例如返回 null 或默认链）。
 * Returns undefined when not found; caller should handle fallback
 * (e.g. return null or default chain).
 *
 * @param chainId 目标链的 EIP-155 ID
 *                EIP-155 ID of the target chain
 * @returns 匹配到的 SupportedChain 对象；或 undefined
 *          Matched SupportedChain object; or undefined
 */
export function getSupportedChainById(chainId: number) {
  return supportedChains.find((chain) => chain.id === chainId);
}

/**
 * 生成区块浏览器的交易详情 URL
 * Generate Block Explorer Transaction Detail URL
 *
 * 若 chainId 未在支持列表中，则返回 null 避免生成无效链接。
 * If chainId is not in the supported list, returns null to avoid generating invalid links.
 *
 * URL 格式：`${explorerUrl}/tx/${txHash}`，适用于 Etherscan 系列浏览器。
 * URL format: `${explorerUrl}/tx/${txHash}`, works for Etherscan-family explorers.
 *
 * @param chainId 交易所在链的 chainId
 *                chainId of the chain where the transaction is
 * @param txHash  交易哈希（0x 开头的十六进制字符串）
 *                Transaction hash (hex string starting with 0x)
 * @returns 完整的交易详情 URL 字符串；未识别链则返回 null
 *          Full transaction detail URL string; returns null for unknown chains
 */
export function getExplorerTxUrl(chainId: number, txHash: string) {
  const chain = getSupportedChainById(chainId);
  if (!chain) {
    return null;
  }

  return `${chain.explorerUrl}/tx/${txHash}`;
}

/**
 * 根据 chainId 获取该链的原生代币符号
 * Get Native Currency Symbol by ChainId
 *
 * 未找到 chainId 时兜底返回 "ETH"（大多数 EVM 链默认符号），避免前端显示空值。
 * Falls back to "ETH" when chainId is not found (default symbol for most EVM chains),
 * preventing empty displays on the frontend.
 *
 * @param chainId 目标链的 chainId
 *                chainId of the target chain
 * @returns 原生代币符号（如 ETH / POL / BNB / tBNB 等）
 *          Native currency symbol (e.g. ETH / POL / BNB / tBNB, etc.)
 */
export function getNativeCurrencySymbolByChainId(chainId: number) {
  return getSupportedChainById(chainId)?.nativeCurrencySymbol ?? "ETH";
}
