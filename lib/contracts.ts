import { getAbiItem, getAddress, isAddress, type Abi } from "viem";
import { ProxyAgent, fetch as undiciFetch } from "undici";

const defaultEtherscanApiUrl = "https://api.etherscan.io/v2/api";
const sepoliaChainId = 11155111;
const etherscanProxyUrl = process.env.ETHERSCAN_PROXY_URL?.trim();
const etherscanProxyAgent = etherscanProxyUrl
  ? new ProxyAgent(etherscanProxyUrl)
  : undefined;

type EtherscanAbiResponse =
  | {
      status: "1";
      message: string;
      result: string;
    }
  | {
      status: "0";
      message: string;
      result: string;
    };

type GetContractAbiOptions = {
  address: string;
  chainId?: number;
  apiKey?: string;
  apiUrl?: string;
};

type FetchResponse = {
  ok: boolean;
  json(): Promise<unknown>;
};

export function normalizeContractAddress(address: string) {
  if (!isAddress(address)) {
    throw new Error("Invalid contract address");
  }

  return getAddress(address);
}

export async function getContractAbi({
  address: addressValue,
  chainId = sepoliaChainId,
  apiKey = process.env.ETHERSCAN_API_KEY?.trim(),
  apiUrl = process.env.ETHERSCAN_API_URL?.trim() ?? defaultEtherscanApiUrl,
}: GetContractAbiOptions): Promise<Abi> {
  const address = normalizeContractAddress(addressValue);

  if (!apiKey) {
    throw new Error("ETHERSCAN_API_KEY is required to fetch contract ABI.");
  }

  const params = new URLSearchParams({
    chainid: chainId.toString(),
    module: "contract",
    action: "getabi",
    address,
    apikey: apiKey,
  });

  let response: FetchResponse;
  const url = `${apiUrl}?${params}`;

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
    throw new Error("Unable to fetch contract ABI from Etherscan.");
  }

  const payload = (await response.json()) as EtherscanAbiResponse;

  if (payload.status === "0") {
    throw new Error(payload.result || "Contract ABI is unavailable.");
  }

  const abi = JSON.parse(payload.result) as unknown;

  if (!Array.isArray(abi)) {
    throw new Error("Etherscan returned an invalid ABI payload.");
  }

  return abi as Abi;
}

export function findContractAbiItem(abi: Abi, name: string) {
  return getAbiItem({
    abi,
    name,
  });
}
