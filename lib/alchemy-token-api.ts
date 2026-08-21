/**
 * Alchemy Token API 封装模块 — 代币余额、元数据、资产转账查询
 * Alchemy Token API Wrapper Module — Token balance, metadata, asset transfer queries
 *
 * 该模块基于 Alchemy Enhanced APIs（通过 JSON-RPC 调用 alchemy_get* 系列方法），
 * 封装了多链（Ethereum、Polygon、Optimism、Arbitrum、Base、BSC 及对应测试网）的
 * 代币余额扫描、ERC20 元数据查询、钱包资产转账历史查询等核心功能。
 * This module is built on top of Alchemy Enhanced APIs (via JSON-RPC calling the
 * alchemy_get* family of methods), wrapping multi-chain (Ethereum, Polygon,
 * Optimism, Arbitrum, Base, BSC plus corresponding testnets) token balance scans,
 * ERC20 metadata queries, wallet asset transfer history queries and other core functions.
 *
 * RPC URL 解析优先级（按链）：
 * RPC URL resolution priority (per chain):
 *  1. ALCHEMY_<CHAIN>_RPC_URL（服务端环境变量，最高优先级）
 *     ALCHEMY_<CHAIN>_RPC_URL (server-side env var, highest priority)
 *  2. NEXT_PUBLIC_<CHAIN>_RPC_URL（公开环境变量）
 *     NEXT_PUBLIC_<CHAIN>_RPC_URL (public env var)
 *  3. ALCHEMY_API_KEY + 预设 networkSlug 自动拼接（兜底）
 *     ALCHEMY_API_KEY + preset networkSlug auto-concatenation (fallback)
 *
 * 主要导出：
 * Main exports:
 *  - 链配置：assertAlchemySupportedChainId / getAlchemyChainConfig / getAlchemyRpcUrl / getAlchemyPublicClient
 *    Chain config: assertAlchemySupportedChainId / getAlchemyChainConfig / getAlchemyRpcUrl / getAlchemyPublicClient
 *  - 代币：getAlchemyTokenBalances / getAlchemyTokenMetadata
 *    Tokens: getAlchemyTokenBalances / getAlchemyTokenMetadata
 *  - 交易：getAlchemyAssetTransfers（含 outgoing + incoming 合并、去重、按时间排序）
 *    Transactions: getAlchemyAssetTransfers (with outgoing + incoming merge, dedup, sort by time)
 */

import {
  createPublicClient,
  formatUnits,
  getAddress,
  http,
  isAddress,
  type Address,
  type Chain,
} from "viem";
import {
  arbitrum,
  arbitrumSepolia,
  base,
  baseSepolia,
  bsc,
  bscTestnet,
  mainnet,
  optimism,
  optimismSepolia,
  polygon,
  polygonAmoy,
  sepolia,
} from "viem/chains";

/**
 * Alchemy 单条链配置类型 — env key + viem chain + network slug 映射
 * Alchemy Single-Chain Config Type — env key + viem chain + network slug mapping
 *
 * @property chain         viem 预定义的 Chain 对象（含区块参数、RPC 等元数据）
 *                          viem predefined Chain object (with block params, RPC and other metadata)
 * @property envKey        服务端环境变量名，如 ALCHEMY_MAINNET_RPC_URL
 *                          Server-side env var name, e.g. ALCHEMY_MAINNET_RPC_URL
 * @property publicEnvKey  公开环境变量名，如 NEXT_PUBLIC_MAINNET_RPC_URL
 *                          Public env var name, e.g. NEXT_PUBLIC_MAINNET_RPC_URL
 * @property networkSlug   Alchemy 官方网络 slug，用于自动拼接 RPC URL
 *                          Alchemy official network slug, used for auto-constructing RPC URLs
 */
type AlchemyChainConfig = {
  chain: Chain;
  envKey: string;
  publicEnvKey: string;
  networkSlug: string;
};

/**
 * Alchemy 全量支持链配置表 — 以 chainId 为 key 的只读 Record
 * Alchemy Full Supported Chain Config Table — Readonly Record keyed by chainId
 *
 * 使用 `as const satisfies ...` 保证值的字面量类型同时满足结构约束，
 * 后续可以用 keyof typeof alchemyChains 直接得到支持的 chainId 联合类型。
 * Uses `as const satisfies ...` to ensure literal value types while still satisfying
 * the structural constraint. Later you can use keyof typeof alchemyChains to directly
 * get the supported chainId union type.
 *
 * 包含 12 条链：主网 6 条 + 对应测试网 6 条
 * Includes 12 chains: 6 mainnets + 6 corresponding testnets
 */
const alchemyChains = {
  [mainnet.id]: {
    chain: mainnet,
    envKey: "ALCHEMY_MAINNET_RPC_URL",
    publicEnvKey: "NEXT_PUBLIC_MAINNET_RPC_URL",
    networkSlug: "eth-mainnet",
  },
  [sepolia.id]: {
    chain: sepolia,
    envKey: "ALCHEMY_SEPOLIA_RPC_URL",
    publicEnvKey: "NEXT_PUBLIC_SEPOLIA_RPC_URL",
    networkSlug: "eth-sepolia",
  },
  [polygon.id]: {
    chain: polygon,
    envKey: "ALCHEMY_POLYGON_RPC_URL",
    publicEnvKey: "NEXT_PUBLIC_POLYGON_RPC_URL",
    networkSlug: "polygon-mainnet",
  },
  [polygonAmoy.id]: {
    chain: polygonAmoy,
    envKey: "ALCHEMY_POLYGON_AMOY_RPC_URL",
    publicEnvKey: "NEXT_PUBLIC_POLYGON_AMOY_RPC_URL",
    networkSlug: "polygon-amoy",
  },
  [optimism.id]: {
    chain: optimism,
    envKey: "ALCHEMY_OPTIMISM_RPC_URL",
    publicEnvKey: "NEXT_PUBLIC_OPTIMISM_RPC_URL",
    networkSlug: "opt-mainnet",
  },
  [optimismSepolia.id]: {
    chain: optimismSepolia,
    envKey: "ALCHEMY_OPTIMISM_SEPOLIA_RPC_URL",
    publicEnvKey: "NEXT_PUBLIC_OPTIMISM_SEPOLIA_RPC_URL",
    networkSlug: "opt-sepolia",
  },
  [base.id]: {
    chain: base,
    envKey: "ALCHEMY_BASE_RPC_URL",
    publicEnvKey: "NEXT_PUBLIC_BASE_RPC_URL",
    networkSlug: "base-mainnet",
  },
  [baseSepolia.id]: {
    chain: baseSepolia,
    envKey: "ALCHEMY_BASE_SEPOLIA_RPC_URL",
    publicEnvKey: "NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL",
    networkSlug: "base-sepolia",
  },
  [arbitrum.id]: {
    chain: arbitrum,
    envKey: "ALCHEMY_ARBITRUM_RPC_URL",
    publicEnvKey: "NEXT_PUBLIC_ARBITRUM_RPC_URL",
    networkSlug: "arb-mainnet",
  },
  [arbitrumSepolia.id]: {
    chain: arbitrumSepolia,
    envKey: "ALCHEMY_ARBITRUM_SEPOLIA_RPC_URL",
    publicEnvKey: "NEXT_PUBLIC_ARBITRUM_SEPOLIA_RPC_URL",
    networkSlug: "arb-sepolia",
  },
  [bsc.id]: {
    chain: bsc,
    envKey: "ALCHEMY_BNB_RPC_URL",
    publicEnvKey: "NEXT_PUBLIC_BNB_RPC_URL",
    networkSlug: "bnb-mainnet",
  },
  [bscTestnet.id]: {
    chain: bscTestnet,
    envKey: "ALCHEMY_BNB_TESTNET_RPC_URL",
    publicEnvKey: "NEXT_PUBLIC_BNB_TESTNET_RPC_URL",
    networkSlug: "bnb-testnet",
  },
} as const satisfies Record<number, AlchemyChainConfig>;

/**
 * Alchemy 支持的链 ID 联合类型 — 从 alchemyChains 的 key 推导
 * Alchemy Supported Chain ID Union Type — Derived from alchemyChains keys
 */
export type AlchemySupportedChainId = keyof typeof alchemyChains;

/**
 * Alchemy JSON-RPC 标准响应包络类型 — 成功或错误
 * Alchemy JSON-RPC Standard Response Envelope Type — Success or error
 *
 * @template T 成功时 result 字段的类型
 *             Type of result field when successful
 */
type AlchemyRpcResponse<T> =
  | {
      jsonrpc: "2.0";
      id: number;
      result: T;
    }
  | {
      jsonrpc: "2.0";
      id: number;
      error: {
        code: number;
        message: string;
      };
    };

/**
 * alchemy_getTokenBalances 原始返回结构 — 单个地址的多代币余额列表
 * alchemy_getTokenBalances Raw Return Structure — Multi-token balance list for a single address
 *
 * @property address      查询的钱包地址（原样返回）
 *                         The queried wallet address (returned as-is)
 * @property tokenBalances 每个合约地址的余额结果（可能含 error 字段）
 *                         Balance result for each contract address (may contain error field)
 */
type TokenBalancesResult = {
  address: string;
  tokenBalances: Array<{
    contractAddress: string;
    tokenBalance: string | null;
    error: string | null;
  }>;
};

/**
 * alchemy_getTokenMetadata 原始返回结构 — 单个 ERC20 代币元数据
 * alchemy_getTokenMetadata Raw Return Structure — Single ERC20 token metadata
 */
type TokenMetadataResult = {
  decimals: number | null;
  logo: string | null;
  name: string | null;
  symbol: string | null;
};

/**
 * alchemy_getAssetTransfers 单条转账记录 — Alchemy 增强格式
 * alchemy_getAssetTransfers Single Transfer Record — Alchemy enhanced format
 *
 * 包含区块号、分类（external/erc20/erc721/erc1155）、交易哈希、收发地址、
 * 金额、原生/代币符号、唯一 ID、可选元数据（时间戳）、rawContract（含原始 value 等）
 * Contains block number, category (external/erc20/erc721/erc1155), tx hash, from/to addresses,
 * amount, native/token symbol, unique ID, optional metadata (timestamp), rawContract (includes raw value etc.)
 */
type AssetTransfer = {
  blockNum: string;
  category: string;
  hash: string;
  from: string;
  to: string | null;
  value: number | null;
  asset: string | null;
  uniqueId: string;
  metadata?: {
    blockTimestamp?: string;
  };
  rawContract?: {
    value?: string | null;
    address?: string | null;
    decimal?: string | null;
  };
};

/**
 * alchemy_getAssetTransfers 原始返回结构 — 转账数组 + 分页标记
 * alchemy_getAssetTransfers Raw Return Structure — Transfer array + pagination marker
 */
type AssetTransfersResult = {
  transfers: AssetTransfer[];
  pageKey?: string;
};

/**
 * 统一的 Alchemy 代币余额条目类型 — 经过元数据合并 + 格式化后的标准结构
 * Unified Alchemy Token Balance Entry Type — Standard structure after metadata merge + formatting
 *
 * @property contractAddress 代币合约地址（checksum Address 类型）
 *                            Token contract address (checksum Address type)
 * @property name            代币名称（已兜底 Unknown Token）
 *                            Token name (already fallback to Unknown Token)
 * @property symbol          代币符号（已兜底 UNKNOWN）
 *                            Token symbol (already fallback to UNKNOWN)
 * @property decimals        代币小数位（已兜底 18，经过 normalizeDecimals）
 *                            Token decimals (already fallback to 18, via normalizeDecimals)
 * @property tokenBalanceHex 原始余额的 16 进制字符串（0x 开头）
 *                            Original balance hex string (starting with 0x)
 * @property rawBalance      BigInt.toString() 后的原始余额（未除以 decimals）
 *                            Raw balance after BigInt.toString() (not divided by decimals)
 * @property formattedBalance formatUnits 格式化后的余额可读字符串
 *                            Human-readable balance string after formatUnits
 * @property logo            代币 Logo URL，可能为 null
 *                            Token Logo URL, may be null
 */
export type AlchemyTokenBalance = {
  contractAddress: Address;
  name: string;
  symbol: string;
  decimals: number;
  tokenBalanceHex: string;
  rawBalance: string;
  formattedBalance: string;
  logo: string | null;
};

/**
 * 断言并转换值为 Alchemy 支持的 chainId — 安全类型守卫
 * Assert and Convert Value to Alchemy-Supported chainId — Safe type guard
 *
 * 接收任意值（string/number/null），先转 Number（null 或 undefined 回退为主网 1），
 * 若不在 alchemyChains 的 key 中则抛错，否则返回已收窄的 AlchemySupportedChainId 类型。
 * Accepts any value (string/number/null), first converts to Number
 * (null or undefined fallback to mainnet 1). Throws if not present in alchemyChains keys,
 * otherwise returns the narrowed AlchemySupportedChainId type.
 *
 * @param value 待校验的 chainId（可能来自 query param / URL 段 / 配置）
 *              chainId to validate (may come from query param / URL segment / config)
 * @returns 收窄后的 AlchemySupportedChainId
 *          Narrowed AlchemySupportedChainId
 * @throws Error 不支持的链时抛出 "Unsupported Alchemy token chain"
 *         Throws Error "Unsupported Alchemy token chain" for unsupported chains
 */
export function assertAlchemySupportedChainId(value: string | number | null) {
  const chainId = Number(value ?? mainnet.id);

  if (!Object.prototype.hasOwnProperty.call(alchemyChains, chainId)) {
    throw new Error("Unsupported Alchemy token chain");
  }

  return chainId as AlchemySupportedChainId;
}

/**
 * 按支持的 chainId 获取完整 Alchemy 配置对象
 * Get Full Alchemy Config Object by Supported chainId
 *
 * @param chainId 已断言为支持的 chainId
 *                chainId already asserted as supported
 * @returns 含 chain / envKey / publicEnvKey / networkSlug 的配置
 *          Config with chain / envKey / publicEnvKey / networkSlug
 */
export function getAlchemyChainConfig(chainId: AlchemySupportedChainId) {
  return alchemyChains[chainId];
}

/**
 * 根据 chainId 解析出最终可用的 Alchemy RPC URL
 * Resolve the Final Usable Alchemy RPC URL by chainId
 *
 * 优先级（同链）：
 * Priority (same chain):
 *  1. ALCHEMY_<CHAIN>_RPC_URL（服务端私密配置，通常走更高配额的节点）
 *     ALCHEMY_<CHAIN>_RPC_URL (server-side private config, usually higher quota endpoint)
 *  2. NEXT_PUBLIC_<CHAIN>_RPC_URL（公开配置，可共享给客户端）
 *     NEXT_PUBLIC_<CHAIN>_RPC_URL (public config, can be shared with client)
 *  3. ALCHEMY_API_KEY 存在时：自动拼接 https://${networkSlug}.g.alchemy.com/v2/${apiKey}
 *     When ALCHEMY_API_KEY exists: auto-assemble https://${networkSlug}.g.alchemy.com/v2/${apiKey}
 *  4. 以上都缺失 → 抛错，提示需要的 env 变量
 *     All missing → throw error listing required env vars
 *
 * @param chainId 目标链
 *                Target chain
 * @returns 有效的 RPC 完整 URL
 *          Valid full RPC URL
 * @throws Error 三种配置路径全缺失时抛出
 *         Throws Error when all three configuration paths are missing
 */
export function getAlchemyRpcUrl(chainId: AlchemySupportedChainId) {
  const { envKey, publicEnvKey, networkSlug } = getAlchemyChainConfig(chainId);
  const rpcUrl = process.env[envKey]?.trim() || process.env[publicEnvKey]?.trim();
  const apiKey = process.env.ALCHEMY_API_KEY?.trim();

  if (!rpcUrl) {
    if (apiKey) {
      return `https://${networkSlug}.g.alchemy.com/v2/${apiKey}`;
    }

    throw new Error(
      `${envKey}, ${publicEnvKey}, or ALCHEMY_API_KEY is required for token balance and allowance scans.`,
    );
  }

  return rpcUrl;
}

/**
 * 根据 chainId 创建标准 viem PublicClient — 用于常规链上读写
 * Create Standard viem PublicClient by chainId — For general on-chain reads/writes
 *
 * 底层用 http() transport，URL 来自 getAlchemyRpcUrl。
 * 可直接调用 readContract / getBlock / simulateContract 等 viem 标准 API。
 * Under the hood uses http() transport, URL comes from getAlchemyRpcUrl.
 * Can directly call viem standard APIs like readContract / getBlock / simulateContract.
 *
 * @param chainId 目标链
 *                Target chain
 * @returns 绑定到指定链的 viem PublicClient
 *          viem PublicClient bound to the specified chain
 */
export function getAlchemyPublicClient(chainId: AlchemySupportedChainId) {
  const config = getAlchemyChainConfig(chainId);

  return createPublicClient({
    chain: config.chain,
    transport: http(getAlchemyRpcUrl(chainId)),
  });
}

/**
 * 通用 Alchemy JSON-RPC 调用包装 — 自动发 POST、解析结果、处理错误
 * Generic Alchemy JSON-RPC Call Wrapper — Auto send POST, parse result, handle errors
 *
 * - HTTP 非 2xx：抛 "Alchemy RPC request failed with HTTP NNN."
 *   HTTP non-2xx: throw "Alchemy RPC request failed with HTTP NNN."
 * - JSON-RPC 含 error 字段：抛 payload.error.message
 *   JSON-RPC has error field: throw payload.error.message
 * - 成功：返回类型为 T 的 result
 *   Success: return result typed as T
 *
 * cache: "no-store" 保证实时余额/转账不落缓存。
 * cache: "no-store" ensures real-time balances/transfers never hit the cache.
 *
 * @template T        result 字段的期望类型
 *                    Expected type of the result field
 * @param chainId     目标链
 *                    Target chain
 * @param method      JSON-RPC 方法名，如 alchemy_getTokenBalances
 *                    JSON-RPC method name, e.g. alchemy_getTokenBalances
 * @param params      调用参数数组（JSON-RPC params）
 *                    Call parameter array (JSON-RPC params)
 * @returns           解析后的 result 数据
 *                    Parsed result data
 */
export async function callAlchemyRpc<T>({
  chainId,
  method,
  params,
}: {
  chainId: AlchemySupportedChainId;
  method: string;
  params: unknown[];
}) {
  const response = await fetch(getAlchemyRpcUrl(chainId), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Alchemy RPC request failed with HTTP ${response.status}.`);
  }

  const payload = (await response.json()) as AlchemyRpcResponse<T>;

  if ("error" in payload) {
    throw new Error(payload.error.message);
  }

  return payload.result;
}

/**
 * 规范化资产转账的显示金额（字符串形式）— 辅助函数
 * Normalize the Display Amount of an Asset Transfer (as string) — Helper function
 *
 * 优先级：
 * Priority:
 *  1. transfer.value 是有限数字 → 直接 toString()
 *     transfer.value is finite number → toString() directly
 *  2. 分类为 erc721/erc1155 → 返回 "1"（NFT 默认数量）
 *     Category is erc721/erc1155 → return "1" (NFT default quantity)
 *  3. 其他兜底 → 返回 "0"
 *     Other fallback → return "0"
 *
 * @param transfer 原始 Alchemy 转账记录
 *                 Raw Alchemy transfer record
 * @returns 用于展示的金额字符串
 *          Amount string suitable for display
 */
function normalizeAssetTransferValue(transfer: AssetTransfer) {
  if (typeof transfer.value === "number" && Number.isFinite(transfer.value)) {
    return transfer.value.toString();
  }

  if (transfer.category === "erc721" || transfer.category === "erc1155") {
    return "1";
  }

  return "0";
}

/**
 * 从 Alchemy 转账记录提取秒级时间戳字符串（Unix 秒）
 * Extract Second-level Timestamp String from an Alchemy Transfer Record (Unix seconds)
 *
 * 优先读取 metadata.blockTimestamp 并解析为毫秒时间戳，再除以 1000 向下取整。
 * 解析失败（无 metadata / 非法时间字符串）则返回 "0"。
 * First reads metadata.blockTimestamp and parses to ms timestamp, then divides
 * by 1000 and floors. On parse failure (no metadata / invalid time string) returns "0".
 *
 * @param transfer 原始 Alchemy 转账记录
 *                 Raw Alchemy transfer record
 * @returns Unix 秒时间戳字符串；解析失败返回 "0"
 *          Unix seconds timestamp string; returns "0" on parse failure
 */
function getTransferTimestampSeconds(transfer: AssetTransfer) {
  const timestamp = transfer.metadata?.blockTimestamp
    ? Date.parse(transfer.metadata.blockTimestamp)
    : NaN;

  return Number.isFinite(timestamp) ? Math.floor(timestamp / 1000).toString() : "0";
}

/**
 * 查询某钱包地址的资产转账历史（合并发出+接收，去重并按时间倒序）
 * Query Asset Transfer History of a Wallet Address (merge outgoing + incoming, dedup and sort by time desc)
 *
 * 实现思路：
 * Implementation:
 *  1. 并行调用两次 alchemy_getAssetTransfers：一次 fromAddress = address，
 *     一次 toAddress = address，覆盖发出和接收
 *     Parallel call alchemy_getAssetTransfers twice: once with fromAddress = address,
 *     once with toAddress = address, covering both sent and received
 *  2. 用 Map + uniqueId 合并去重（一笔交易的收发不会重复）
 *     Dedup merge via Map + uniqueId (no double-counting for same tx)
 *  3. 按块时间倒序后截取前 maxCount 条
 *     Sort by block time desc then slice top maxCount
 *  4. 将 Alchemy 原始字段映射成与 Etherscan tx list 类似的字段结构（便于统一 UI）
 *     Map raw Alchemy fields into a field structure similar to Etherscan tx list
 *     (facilitates unified UI)
 *
 * 扫描范围：external（原生币）+ erc20 + erc721 + erc1155；包含 zero-value 交易
 * （如授权 approve 等交互类操作），excludesZeroValue=false。
 * Scan scope: external (native) + erc20 + erc721 + erc1155; includes zero-value
 * transactions (e.g. approve interactions), excludesZeroValue=false.
 *
 * @param address  要查询的钱包地址（Address 类型）
 *                 Wallet address to query (Address type)
 * @param chainId  目标链
 *                 Target chain
 * @param maxCount 返回的最大交易条数（默认 10；向下兼容最小值 1）
 *                 Max transfer records to return (default 10; minimum clamped to 1)
 * @returns        统一结构的转账列表（按时间最新优先），字段包括 blockNumber /
 *                 timeStamp / hash / from / to / value / asset / valueFormatted / category / contractAddress 等
 *                 Unified-structure transfer list (newest first), fields include
 *                 blockNumber / timeStamp / hash / from / to / value / asset /
 *                 valueFormatted / category / contractAddress etc.
 */
export async function getAlchemyAssetTransfers({
  address,
  chainId,
  maxCount = 10,
}: {
  address: Address;
  chainId: AlchemySupportedChainId;
  maxCount?: number;
}) {
  const baseParams = {
    fromBlock: "0x0",
    toBlock: "latest",
    category: ["external", "erc20", "erc721", "erc1155"],
    excludeZeroValue: false,
    maxCount: `0x${Math.max(maxCount, 1).toString(16)}`,
    order: "desc",
    withMetadata: true,
  };
  const [sentTransfers, receivedTransfers] = await Promise.all([
    callAlchemyRpc<AssetTransfersResult>({
      chainId,
      method: "alchemy_getAssetTransfers",
      params: [
        {
          ...baseParams,
          fromAddress: address,
        },
      ],
    }),
    callAlchemyRpc<AssetTransfersResult>({
      chainId,
      method: "alchemy_getAssetTransfers",
      params: [
        {
          ...baseParams,
          toAddress: address,
        },
      ],
    }),
  ]);
  const uniqueTransfers = new Map<string, AssetTransfer>();

  for (const transfer of [
    ...sentTransfers.transfers,
    ...receivedTransfers.transfers,
  ]) {
    uniqueTransfers.set(transfer.uniqueId, transfer);
  }

  return [...uniqueTransfers.values()]
    .sort(
      (a, b) =>
        Number(getTransferTimestampSeconds(b)) -
        Number(getTransferTimestampSeconds(a)),
    )
    .slice(0, maxCount)
    .map((transfer) => ({
      blockNumber: BigInt(transfer.blockNum).toString(),
      timeStamp: getTransferTimestampSeconds(transfer),
      hash: transfer.hash,
      from: transfer.from,
      to: transfer.to ?? "",
      value: transfer.rawContract?.value
        ? BigInt(transfer.rawContract.value).toString()
        : "0",
      isError: "0",
      txreceipt_status: "1",
      functionName: transfer.category,
      input: "0x",
      asset: transfer.asset ?? transfer.category.toUpperCase(),
      valueFormatted: normalizeAssetTransferValue(transfer),
      category: transfer.category,
      contractAddress: transfer.rawContract?.address ?? null,
    }));
}

/**
 * 解析 16 进制代币余额字符串为 BigInt
 * Parse Hex Token Balance String to BigInt
 *
 * null / 空字符串 → BigInt(0)
 * 合法 hex（含 0x 前缀）→ BigInt(value)
 * null / empty string → BigInt(0)
 * valid hex (with 0x prefix) → BigInt(value)
 *
 * @param value Alchemy 返回的 tokenBalance 字段（可能为 null）
 *              tokenBalance field returned by Alchemy (may be null)
 * @returns BigInt 形式的原始余额
 *          Raw balance in BigInt form
 */
function parseBalance(value: string | null) {
  if (!value) {
    return BigInt(0);
  }

  return BigInt(value);
}

/**
 * 规范化代币 decimals 值 — 非法/缺失兜底为 18
 * Normalize Token Decimals Value — Fallback to 18 for invalid/missing
 *
 * NaN / null / 负数 → 18；
 * 非整数 → Math.floor 向下取整（避免小数位被当成整数放大）
 * NaN / null / negative → 18;
 * non-integer → Math.floor (prevents fractional decimals being interpreted as inflated integers)
 *
 * @param value 原始 decimals（来自 API，可能缺失或异常）
 *              Raw decimals (from API, may be missing or abnormal)
 * @returns 可用的 decimals 整数
 *          Usable decimals integer
 */
function normalizeDecimals(value: number | null) {
  if (!Number.isFinite(value) || value === null || value < 0) {
    return 18;
  }

  return Math.floor(value);
}

/**
 * 查询单个 ERC20 代币合约的元数据（名称/符号/小数位/Logo）
 * Query Metadata of a Single ERC20 Token Contract (name/symbol/decimals/Logo)
 *
 * 内部调用 alchemy_getTokenMetadata，对返回的 null 值做了兜底：
 * Internally calls alchemy_getTokenMetadata, provides fallbacks for null returns:
 *  - name    → "Unknown Token"
 *  - symbol  → "UNKNOWN"
 *  - decimals → 18（经过 normalizeDecimals）
 *
 * @param contractAddress 代币合约地址
 *                        Token contract address
 * @param chainId         目标链
 *                        Target chain
 * @returns               标准化后的元数据对象（字段无 null，除了 logo）
 *                        Normalized metadata object (fields non-null except logo)
 */
export async function getAlchemyTokenMetadata(
  contractAddress: Address,
  chainId: AlchemySupportedChainId,
) {
  const metadata = await callAlchemyRpc<TokenMetadataResult>({
    chainId,
    method: "alchemy_getTokenMetadata",
    params: [contractAddress],
  });

  return {
    decimals: normalizeDecimals(metadata.decimals),
    logo: metadata.logo,
    name: metadata.name || "Unknown Token",
    symbol: metadata.symbol || "UNKNOWN",
  };
}

/**
 * 查询钱包的全部非零 ERC20 代币余额，并附带每个代币的元数据与格式化结果
 * Query All Non-Zero ERC20 Token Balances of a Wallet, with Per-Token Metadata and Formatted Results
 *
 * 流程：
 * Flow:
 *  1. alchemy_getTokenBalances(address, "erc20") 拉取所有代币余额快照
 *     alchemy_getTokenBalances(address, "erc20") fetch all token balance snapshots
 *  2. 过滤：合约地址合法 + 无 error + 余额 > 0 → 非零余额过滤
 *     Filter: valid contract address + no error + balance > 0 → non-zero balance filter
 *  3. 截断：最多取前 maxTokens（默认 100）个，避免代币过多时触发 API burst
 *     Truncate: take first maxTokens (default 100) at most, to avoid API burst
 *     when the wallet has too many tokens
 *  4. 并行 Promise.all：对每个代币并行调用 getAlchemyTokenMetadata 拉元数据，
 *     同时用 formatUnits(decimals) 格式化可读余额
 *     Parallel Promise.all: for each token call getAlchemyTokenMetadata in parallel,
 *     and format human-readable balance with formatUnits(decimals)
 *
 * @param address   要扫描的钱包地址
 *                  Wallet address to scan
 * @param chainId   目标链
 *                  Target chain
 * @param maxTokens 最多返回的代币数量（默认 100）
 *                  Max tokens to return (default 100)
 * @returns         AlchemyTokenBalance[]，按余额降序的原始顺序（由 Alchemy 返回）
 *                  AlchemyTokenBalance[], in original order (balance desc, returned by Alchemy)
 */
export async function getAlchemyTokenBalances({
  address,
  chainId,
  maxTokens = 100,
}: {
  address: Address;
  chainId: AlchemySupportedChainId;
  maxTokens?: number;
}) {
  const balances = await callAlchemyRpc<TokenBalancesResult>({
    chainId,
    method: "alchemy_getTokenBalances",
    params: [address, "erc20"],
  });

  const nonZeroBalances = balances.tokenBalances
    .filter((token) => {
      if (!token.contractAddress || token.error || !token.tokenBalance) {
        return false;
      }

      return isAddress(token.contractAddress) && parseBalance(token.tokenBalance) > BigInt(0);
    })
    .slice(0, maxTokens);

  return Promise.all(
    nonZeroBalances.map(async (token) => {
      const contractAddress = getAddress(token.contractAddress);
      const rawBalance = parseBalance(token.tokenBalance);
      const metadata = await getAlchemyTokenMetadata(contractAddress, chainId);

      return {
        contractAddress,
        name: metadata.name,
        symbol: metadata.symbol,
        decimals: metadata.decimals,
        tokenBalanceHex: token.tokenBalance ?? "0x0",
        rawBalance: rawBalance.toString(),
        formattedBalance: formatUnits(rawBalance, metadata.decimals),
        logo: metadata.logo,
      } satisfies AlchemyTokenBalance;
    }),
  );
}
