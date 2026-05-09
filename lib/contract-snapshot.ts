import {
  createPublicClient,
  formatEther,
  formatGwei,
  getAddress,
  http,
  isAddress,
  type Address,
  type Hex,
} from "viem";
import { arbitrum, base, mainnet, sepolia } from "viem/chains";

const mainnetRpcUrl =
  process.env.MAINNET_RPC_URL?.trim() ||
  process.env.NEXT_PUBLIC_MAINNET_RPC_URL?.trim() ||
  mainnet.rpcUrls.default.http[0];

const sepoliaRpcUrl =
  process.env.SEPOLIA_RPC_URL?.trim() ||
  process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL?.trim() ||
  sepolia.rpcUrls.default.http[0];

const baseRpcUrl =
  process.env.BASE_RPC_URL?.trim() ||
  process.env.NEXT_PUBLIC_BASE_RPC_URL?.trim() ||
  base.rpcUrls.default.http[0];

const arbitrumRpcUrl =
  process.env.ARBITRUM_RPC_URL?.trim() ||
  process.env.NEXT_PUBLIC_ARBITRUM_RPC_URL?.trim() ||
  arbitrum.rpcUrls.default.http[0];

const contractLookupChains = {
  [mainnet.id]: {
    chain: mainnet,
    rpcUrl: mainnetRpcUrl,
  },
  [sepolia.id]: {
    chain: sepolia,
    rpcUrl: sepoliaRpcUrl,
  },
  [base.id]: {
    chain: base,
    rpcUrl: baseRpcUrl,
  },
  [arbitrum.id]: {
    chain: arbitrum,
    rpcUrl: arbitrumRpcUrl,
  },
} as const;

export type ContractLookupChainId = keyof typeof contractLookupChains;

export function assertContractLookupChainId(chainIdValue: string | number) {
  const chainId = Number(chainIdValue);

  if (
    chainId !== mainnet.id &&
    chainId !== sepolia.id &&
    chainId !== base.id &&
    chainId !== arbitrum.id
  ) {
    throw new Error("Unsupported contract lookup chain");
  }

  return chainId as ContractLookupChainId;
}

export function assertContractAddress(value: string): Address {
  if (!isAddress(value)) {
    throw new Error("Invalid Ethereum address");
  }

  return getAddress(value);
}

export async function getContractStateSnapshot(
  addressValue: string,
  chainIdValue: string | number = mainnet.id,
) {
  const chainId = assertContractLookupChainId(chainIdValue);
  const address = assertContractAddress(addressValue);
  const config = contractLookupChains[chainId];
  const client = createPublicClient({
    chain: config.chain,
    transport: http(config.rpcUrl),
  });

  const [balance, bytecode, transactionCount] = await Promise.all([
    client.getBalance({ address }),
    client.getBytecode({ address }),
    client.getTransactionCount({ address }),
  ]);
  const bytecodeSize = bytecode ? Math.max((bytecode.length - 2) / 2, 0) : 0;

  return {
    address,
    chainId: config.chain.id,
    network: config.chain.name,
    nativeCurrency: config.chain.nativeCurrency.symbol,
    balanceWei: balance.toString(),
    balanceEth: formatEther(balance),
    bytecodeSize,
    hasBytecode: Boolean(bytecode && bytecode !== "0x"),
    transactionCount,
    explorerUrl: `${config.chain.blockExplorers.default.url}/address/${address}`,
    explorerName: config.chain.blockExplorers.default.name,
  };
}

// ---------------------------------------------------------------------------
// Generic chain helpers (replacing lib/sepolia.ts)
// ---------------------------------------------------------------------------

function getClientForChain(chainIdValue: string | number) {
  const chainId = assertContractLookupChainId(chainIdValue);
  const config = contractLookupChains[chainId];
  return {
    client: createPublicClient({
      chain: config.chain,
      transport: http(config.rpcUrl),
    }),
    config,
  };
}

export async function getNetworkSnapshot(chainIdValue: string | number) {
  const { client, config } = getClientForChain(chainIdValue);
  const [blockNumber, gasPrice, chainId] = await Promise.all([
    client.getBlockNumber(),
    client.getGasPrice(),
    client.getChainId(),
  ]);

  return {
    chainId,
    blockNumber: blockNumber.toString(),
    gasPriceWei: gasPrice.toString(),
    gasPriceGwei: formatGwei(gasPrice),
    explorerUrl: config.chain.blockExplorers.default.url,
    rpcHost: new URL(config.rpcUrl).host,
  };
}

export async function getWalletSnapshot(
  addressValue: string,
  chainIdValue: string | number,
) {
  const { client, config } = getClientForChain(chainIdValue);
  const address = assertContractAddress(addressValue);
  const [balance, transactionCount] = await Promise.all([
    client.getBalance({ address }),
    client.getTransactionCount({ address }),
  ]);

  return {
    address,
    balanceWei: balance.toString(),
    balanceEth: formatEther(balance),
    transactionCount,
    explorerUrl: `${config.chain.blockExplorers.default.url}/address/${address}`,
  };
}

// --- Etherscan transaction helpers ---

const etherscanProxyUrl = process.env.ETHERSCAN_PROXY_URL?.trim();

type EtherscanTransaction = {
  blockNumber: string;
  timeStamp: string;
  hash: string;
  from: string;
  to: string;
  contractAddress?: string;
  value: string;
  gasUsed: string;
  gasPrice: string;
  functionName?: string;
  methodId?: string;
  input?: string;
};

type EtherscanResponse =
  | { status: "1"; message: string; result: EtherscanTransaction[] }
  | { status: "0"; message: string; result: string | EtherscanTransaction[] };

function getTransactionMethod(tx: EtherscanTransaction) {
  if (!tx.to) return "Contract Creation";
  if (tx.functionName) return tx.functionName.split("(")[0] || tx.functionName;
  if (tx.methodId && tx.methodId !== "0x") return tx.methodId;
  return !tx.input || tx.input === "0x" ? "Transfer" : "Call";
}

const maxWalletTransactions = 10;

export async function getWalletTransactions(
  addressValue: string,
  chainIdValue: string | number,
) {
  const { config } = getClientForChain(chainIdValue);
  const address = assertContractAddress(addressValue);
  const apiKey = process.env.ETHERSCAN_API_KEY?.trim();
  const etherscanApiUrl =
    process.env.ETHERSCAN_API_URL?.trim() ?? "https://api.etherscan.io/v2/api";

  if (!apiKey) {
    throw new Error(
      "ETHERSCAN_API_KEY is required to show wallet transaction history.",
    );
  }

  const params = new URLSearchParams({
    chainid: config.chain.id.toString(),
    module: "account",
    action: "txlist",
    address,
    startblock: "0",
    endblock: "99999999",
    page: "1",
    offset: maxWalletTransactions.toString(),
    sort: "desc",
    apikey: apiKey,
  });

  const url = `${etherscanApiUrl}?${params}`;
  let response: { ok: boolean; json(): Promise<unknown> };

  try {
    if (etherscanProxyUrl) {
      const { ProxyAgent, fetch: undiciFetch } = await import("undici");
      const agent = new ProxyAgent(etherscanProxyUrl);
      response = await undiciFetch(url, { dispatcher: agent });
    } else {
      response = await fetch(url, { cache: "no-store" });
    }
  } catch {
    throw new Error(
      "Unable to reach Etherscan API. Check your network, ETHERSCAN_PROXY_URL, or ETHERSCAN_API_URL.",
    );
  }

  if (!response.ok) {
    throw new Error("Unable to load wallet transactions from Etherscan.");
  }

  const payload = (await response.json()) as EtherscanResponse;

  if (payload.status === "0") {
    if (payload.message === "No transactions found") {
      return {
        address,
        explorerUrl: `${config.chain.blockExplorers.default.url}/address/${address}`,
        transactions: [],
        source: "etherscan" as const,
      };
    }
    throw new Error(
      typeof payload.result === "string"
        ? payload.result
        : "Unable to load wallet transactions from Etherscan.",
    );
  }

  const explorerUrl = config.chain.blockExplorers.default.url;

  return {
    address,
    explorerUrl: `${explorerUrl}/address/${address}`,
    transactions: await Promise.all(
      payload.result.map(async (tx) => {
        const feeWei = BigInt(tx.gasUsed) * BigInt(tx.gasPrice);
        const createdContract = !tx.to
          ? null
          : tx.contractAddress && isAddress(tx.contractAddress)
            ? getAddress(tx.contractAddress)
            : null;

        return {
          hash: tx.hash,
          blockNumber: tx.blockNumber,
          timestamp: tx.timeStamp,
          from: getAddress(tx.from),
          to: tx.to ? getAddress(tx.to) : "",
          createdContractAddress: createdContract,
          createdContractExplorerUrl: createdContract
            ? `${explorerUrl}/address/${createdContract}`
            : null,
          valueEth: formatEther(BigInt(tx.value)),
          transactionFeeEth: formatEther(feeWei),
          method: getTransactionMethod(tx),
          explorerUrl: `${explorerUrl}/tx/${tx.hash}`,
        };
      }),
    ),
    source: "etherscan" as const,
  };
}

// --- Event logs ---

export async function getChainLogs({
  address: addressValue,
  fromBlock,
  toBlock,
  chainId,
}: {
  address: string;
  fromBlock: bigint;
  toBlock: bigint;
  chainId: string | number;
}) {
  const { client, config } = getClientForChain(chainId);
  const address = assertContractAddress(addressValue);
  const logs = await client.getLogs({ address, fromBlock, toBlock });
  const explorerUrl = config.chain.blockExplorers.default.url;

  return logs.map((log: { address: `0x${string}`; blockHash: `0x${string}`; blockNumber: bigint | null; data: `0x${string}`; logIndex: number | null; removed: boolean; topics: readonly `0x${string}`[]; transactionHash: `0x${string}`; transactionIndex: number | null }) => ({
    address: log.address,
    blockHash: log.blockHash,
    blockNumber: log.blockNumber?.toString() ?? null,
    data: log.data,
    logIndex: log.logIndex?.toString() ?? null,
    removed: log.removed,
    topics: log.topics as Hex[],
    transactionHash: log.transactionHash,
    transactionIndex: log.transactionIndex?.toString() ?? null,
    explorerUrl: log.transactionHash
      ? `${explorerUrl}/tx/${log.transactionHash}`
      : null,
  }));
}

// --- Reusable public client getter (for direct use) ---

export function getPublicClient(chainIdValue: string | number) {
  return getClientForChain(chainIdValue);
}
