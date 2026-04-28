import { getAddress, isAddress } from "viem";

export function normalizeContractAddress(address: string) {
  if (!isAddress(address)) {
    throw new Error("Invalid contract address");
  }

  return getAddress(address);
}
