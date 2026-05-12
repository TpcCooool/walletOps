export type SupportedChain = {
  id: number;
  name: string;
  type: "mainnet" | "testnet";
  explorerUrl: string;
  nativeCurrencySymbol: string;
  faucetUrl?: string;
};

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

export const mainnetChains = supportedChains.filter(
  (chain) => chain.type === "mainnet",
);

export const testnetChains = supportedChains.filter(
  (chain) => chain.type === "testnet",
);

export function getSupportedChainById(chainId: number) {
  return supportedChains.find((chain) => chain.id === chainId);
}

export function getExplorerTxUrl(chainId: number, txHash: string) {
  const chain = getSupportedChainById(chainId);
  if (!chain) {
    return null;
  }

  return `${chain.explorerUrl}/tx/${txHash}`;
}

export function getNativeCurrencySymbolByChainId(chainId: number) {
  return getSupportedChainById(chainId)?.nativeCurrencySymbol ?? "ETH";
}
