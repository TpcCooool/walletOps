export type SupportedChain = {
  id: number;
  name: string;
  type: "mainnet" | "testnet";
  explorerUrl: string;
  faucetUrl?: string;
};

export const supportedChains = [
  {
    id: 1,
    name: "Ethereum",
    type: "mainnet",
    explorerUrl: "https://etherscan.io",
  },
  {
    id: 137,
    name: "Polygon",
    type: "mainnet",
    explorerUrl: "https://polygonscan.com",
  },
  {
    id: 10,
    name: "Optimism",
    type: "mainnet",
    explorerUrl: "https://optimistic.etherscan.io",
  },
  {
    id: 42161,
    name: "Arbitrum",
    type: "mainnet",
    explorerUrl: "https://arbiscan.io",
  },
  {
    id: 8453,
    name: "Base",
    type: "mainnet",
    explorerUrl: "https://basescan.org",
  },
  {
    id: 11155111,
    name: "Sepolia",
    type: "testnet",
    explorerUrl: "https://sepolia.etherscan.io",
    faucetUrl: "https://www.alchemy.com/faucets/ethereum-sepolia",
  },
  {
    id: 80002,
    name: "Polygon Amoy",
    type: "testnet",
    explorerUrl: "https://amoy.polygonscan.com",
    faucetUrl: "https://faucet.polygon.technology",
  },
  {
    id: 11155420,
    name: "Optimism Sepolia",
    type: "testnet",
    explorerUrl: "https://sepolia-optimism.etherscan.io",
    faucetUrl: "https://www.alchemy.com/faucets/optimism-sepolia",
  },
  {
    id: 421614,
    name: "Arbitrum Sepolia",
    type: "testnet",
    explorerUrl: "https://sepolia.arbiscan.io",
    faucetUrl: "https://www.alchemy.com/faucets/arbitrum-sepolia",
  },
  {
    id: 84532,
    name: "Base Sepolia",
    type: "testnet",
    explorerUrl: "https://sepolia.basescan.org",
    faucetUrl: "https://portal.cdp.coinbase.com/products/faucet",
  },
] as const;

export const mainnetChains = supportedChains.filter(
  (chain) => chain.type === "mainnet",
);

export const testnetChains = supportedChains.filter(
  (chain) => chain.type === "testnet",
);
