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

type AlchemyChainConfig = {
  chain: Chain;
  envKey: string;
  publicEnvKey: string;
  networkSlug: string;
};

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

export type AlchemySupportedChainId = keyof typeof alchemyChains;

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

type TokenBalancesResult = {
  address: string;
  tokenBalances: Array<{
    contractAddress: string;
    tokenBalance: string | null;
    error: string | null;
  }>;
};

type TokenMetadataResult = {
  decimals: number | null;
  logo: string | null;
  name: string | null;
  symbol: string | null;
};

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

type AssetTransfersResult = {
  transfers: AssetTransfer[];
  pageKey?: string;
};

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

export function assertAlchemySupportedChainId(value: string | number | null) {
  const chainId = Number(value ?? mainnet.id);

  if (!Object.prototype.hasOwnProperty.call(alchemyChains, chainId)) {
    throw new Error("Unsupported Alchemy token chain");
  }

  return chainId as AlchemySupportedChainId;
}

export function getAlchemyChainConfig(chainId: AlchemySupportedChainId) {
  return alchemyChains[chainId];
}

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

export function getAlchemyPublicClient(chainId: AlchemySupportedChainId) {
  const config = getAlchemyChainConfig(chainId);

  return createPublicClient({
    chain: config.chain,
    transport: http(getAlchemyRpcUrl(chainId)),
  });
}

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

function normalizeAssetTransferValue(transfer: AssetTransfer) {
  if (typeof transfer.value === "number" && Number.isFinite(transfer.value)) {
    return transfer.value.toString();
  }

  if (transfer.category === "erc721" || transfer.category === "erc1155") {
    return "1";
  }

  return "0";
}

function getTransferTimestampSeconds(transfer: AssetTransfer) {
  const timestamp = transfer.metadata?.blockTimestamp
    ? Date.parse(transfer.metadata.blockTimestamp)
    : NaN;

  return Number.isFinite(timestamp) ? Math.floor(timestamp / 1000).toString() : "0";
}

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

function parseBalance(value: string | null) {
  if (!value) {
    return BigInt(0);
  }

  return BigInt(value);
}

function normalizeDecimals(value: number | null) {
  if (!Number.isFinite(value) || value === null || value < 0) {
    return 18;
  }

  return Math.floor(value);
}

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
