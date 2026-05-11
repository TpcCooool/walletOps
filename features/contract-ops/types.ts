export type NetworkSnapshot = {
  chainId: number;
  blockNumber: string;
  gasPriceWei: string;
  gasPriceGwei: string;
  explorerUrl: string;
  rpcHost: string;
};

export type WalletSnapshot = {
  address: string;
  balanceWei: string;
  balanceEth: string;
  transactionCount: number;
  explorerUrl: string;
};

export type WalletTransaction = {
  hash: string;
  blockNumber: string;
  timestamp: string;
  from: string;
  to: string;
  createdContractAddress: string | null;
  createdContractExplorerUrl: string | null;
  valueEth: string;
  transactionFeeEth: string;
  method: string;
  explorerUrl: string;
};

export type WalletTransactionsSnapshot = {
  address: string;
  explorerUrl: string;
  transactions: WalletTransaction[];
  source: "etherscan";
};

export type ContractSnapshot = {
  address: string;
  chainId: number;
  network: string;
  nativeCurrency: string;
  balanceWei: string;
  balanceEth: string;
  bytecodeSize: number;
  hasBytecode: boolean;
  transactionCount: number;
  explorerUrl: string;
  explorerName: string;
};

export type EventLog = {
  address: string;
  blockHash: string | null;
  blockNumber: string | null;
  data: string;
  logIndex: string | null;
  removed: boolean;
  topics: string[];
  transactionHash: string | null;
  transactionIndex: string | null;
  explorerUrl: string | null;
};
