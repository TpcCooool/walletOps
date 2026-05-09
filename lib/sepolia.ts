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
import { sepolia } from "viem/chains";
import { ProxyAgent, fetch as undiciFetch } from "undici";

const fallbackRpcUrl = sepolia.rpcUrls.default.http[0];
const maxWalletTransactions = 10;
const defaultEtherscanApiUrl = "https://api.etherscan.io/v2/api";
const etherscanProxyUrl = process.env.ETHERSCAN_PROXY_URL?.trim();
const etherscanProxyAgent = etherscanProxyUrl
  ? new ProxyAgent(etherscanProxyUrl)
  : undefined;

export const sepoliaConfig = {
  chainId: sepolia.id,
  name: sepolia.name,
  nativeCurrency: sepolia.nativeCurrency.symbol,
  rpcUrl:
    process.env.SEPOLIA_RPC_URL ??
    process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL ??
    fallbackRpcUrl,
  explorerUrl: sepolia.blockExplorers.default.url,
  faucetUrl: "https://www.alchemy.com/faucets/ethereum-sepolia",
} as const;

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
  | {
      status: "1";
      message: string;
      result: EtherscanTransaction[];
    }
  | {
      status: "0";
      message: string;
      result: string | EtherscanTransaction[];
    };

type FetchResponse = {
  ok: boolean;
  json(): Promise<unknown>;
};

export const sepoliaClient = createPublicClient({
  chain: sepolia,
  transport: http(sepoliaConfig.rpcUrl),
});

export function assertAddress(value: string): Address {
  if (!isAddress(value)) {
    throw new Error("Invalid Ethereum address");
  }

  return getAddress(value);
}

export async function getSepoliaNetworkSnapshot() {
  const [blockNumber, gasPrice, chainId] = await Promise.all([
    sepoliaClient.getBlockNumber(),
    sepoliaClient.getGasPrice(),
    sepoliaClient.getChainId(),
  ]);

  return {
    chainId,
    blockNumber: blockNumber.toString(),
    gasPriceWei: gasPrice.toString(),
    gasPriceGwei: formatGwei(gasPrice),
    explorerUrl: sepoliaConfig.explorerUrl,
    rpcHost: new URL(sepoliaConfig.rpcUrl).host,
  };
}

export async function getSepoliaWalletSnapshot(addressValue: string) {
  const address = assertAddress(addressValue);
  const [balance, transactionCount] = await Promise.all([
    sepoliaClient.getBalance({ address }),
    sepoliaClient.getTransactionCount({ address }),
  ]);

  return {
    address,
    balanceWei: balance.toString(),
    balanceEth: formatEther(balance),
    transactionCount,
    explorerUrl: `${sepoliaConfig.explorerUrl}/address/${address}`,
  };
}

function getTransactionMethod(transaction: EtherscanTransaction) {
  if (!transaction.to) {
    return "Contract Creation";
  }

  if (transaction.functionName) {
    return transaction.functionName.split("(")[0] || transaction.functionName;
  }

  if (transaction.methodId && transaction.methodId !== "0x") {
    return transaction.methodId;
  }

  return !transaction.input || transaction.input === "0x" ? "Transfer" : "Call";
}

function getOptionalAddress(value: string | undefined | null) {
  return value && isAddress(value) ? getAddress(value) : null;
}

async function getCreatedContractAddress(transaction: EtherscanTransaction) {
  const indexedAddress = getOptionalAddress(transaction.contractAddress);

  if (indexedAddress || transaction.to) {
    return indexedAddress;
  }

  try {
    const receipt = await sepoliaClient.getTransactionReceipt({
      hash: transaction.hash as Hex,
    });

    return getOptionalAddress(receipt.contractAddress);
  } catch {
    return null;
  }
}

export async function getSepoliaWalletTransactions(addressValue: string) {
  const address = assertAddress(addressValue);
  const apiKey = process.env.ETHERSCAN_API_KEY?.trim();
  const etherscanApiUrl =
    process.env.ETHERSCAN_API_URL?.trim() ?? defaultEtherscanApiUrl;

  if (!apiKey) {
    throw new Error(
      "ETHERSCAN_API_KEY is required to show wallet transaction history.",
    );
  }

  const params = new URLSearchParams({
    chainid: sepolia.id.toString(),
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
  let response: FetchResponse;
  const url = `${etherscanApiUrl}?${params}`;

  try {
    response = etherscanProxyAgent
      ? await undiciFetch(url, {
          dispatcher: etherscanProxyAgent,
        })
      : await fetch(url, {
          cache: "no-store",
        });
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
        explorerUrl: `${sepoliaConfig.explorerUrl}/address/${address}`,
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

  return {
    address,
    explorerUrl: `${sepoliaConfig.explorerUrl}/address/${address}`,
    transactions: await Promise.all(
      payload.result.map(async (transaction) => {
        const feeWei =
          BigInt(transaction.gasUsed) * BigInt(transaction.gasPrice);
        const createdContractAddress =
          await getCreatedContractAddress(transaction);

        return {
          hash: transaction.hash,
          blockNumber: transaction.blockNumber,
          timestamp: transaction.timeStamp,
          from: getAddress(transaction.from),
          to: transaction.to ? getAddress(transaction.to) : "",
          createdContractAddress,
          createdContractExplorerUrl: createdContractAddress
            ? `${sepoliaConfig.explorerUrl}/address/${createdContractAddress}`
            : null,
          valueEth: formatEther(BigInt(transaction.value)),
          transactionFeeEth: formatEther(feeWei),
          method: getTransactionMethod(transaction),
          explorerUrl: `${sepoliaConfig.explorerUrl}/tx/${transaction.hash}`,
        };
      }),
    ),
    source: "etherscan" as const,
  };
}

export async function getSepoliaContractSnapshot(addressValue: string) {
  const address = assertAddress(addressValue);
  const [balance, bytecode, transactionCount] = await Promise.all([
    sepoliaClient.getBalance({ address }),
    sepoliaClient.getBytecode({ address }),
    sepoliaClient.getTransactionCount({ address }),
  ]);
  const bytecodeSize = bytecode ? Math.max((bytecode.length - 2) / 2, 0) : 0;

  return {
    address,
    chainId: sepolia.id,
    network: sepolia.name,
    nativeCurrency: sepolia.nativeCurrency.symbol,
    balanceWei: balance.toString(),
    balanceEth: formatEther(balance),
    bytecodeSize,
    hasBytecode: Boolean(bytecode && bytecode !== "0x"),
    transactionCount,
    explorerUrl: `${sepoliaConfig.explorerUrl}/address/${address}`,
    explorerName: sepolia.blockExplorers.default.name,
  };
}

export async function getSepoliaLogs({
  address: addressValue,
  fromBlock,
  toBlock,
}: {
  address: string;
  fromBlock: bigint;
  toBlock: bigint;
}) {
  const address = assertAddress(addressValue);
  const logs = await sepoliaClient.getLogs({
    address,
    fromBlock,
    toBlock,
  });

  return logs.map((log) => ({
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
      ? `${sepoliaConfig.explorerUrl}/tx/${log.transactionHash}`
      : null,
  }));
}
