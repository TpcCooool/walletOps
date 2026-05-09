import {
  createPublicClient,
  formatEther,
  getAddress,
  http,
  isAddress,
  type Address,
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
