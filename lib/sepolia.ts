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

const fallbackRpcUrl = sepolia.rpcUrls.default.http[0];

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
    balanceWei: balance.toString(),
    balanceEth: formatEther(balance),
    bytecodeSize,
    hasBytecode: Boolean(bytecode && bytecode !== "0x"),
    transactionCount,
    explorerUrl: `${sepoliaConfig.explorerUrl}/address/${address}`,
  };
}

export async function getSepoliaLogs({
  address: addressValue,
  fromBlock,
  toBlock,
}: {
  address?: string;
  fromBlock: bigint;
  toBlock: bigint;
}) {
  const address = addressValue ? assertAddress(addressValue) : undefined;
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
