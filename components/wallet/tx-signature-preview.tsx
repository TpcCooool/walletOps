"use client";

import { useMemo, useState } from "react";
import {
  encodeFunctionData,
  erc20Abi,
  parseEther,
  parseUnits,
  type Address,
} from "viem";
import { useChainId } from "wagmi";
import { getNativeCurrencySymbolByChainId } from "@/lib/chains";

type PreviewType = "approve" | "permit" | "transfer" | "contractWrite";
const defaultPermitDeadline = "1893456000";

function isHexAddress(value: string) {
  return /^0x[a-fA-F0-9]{40}$/.test(value);
}

function toAddress(value: string) {
  return value as Address;
}

export function TxSignaturePreview() {
  const chainId = useChainId();
  const nativeSymbol = getNativeCurrencySymbolByChainId(chainId);
  const [previewType, setPreviewType] = useState<PreviewType>("approve");
  const [tokenAddress, setTokenAddress] = useState("");
  const [spender, setSpender] = useState("");
  const [to, setTo] = useState("");
  const [owner, setOwner] = useState("");
  const [amount, setAmount] = useState("0");
  const [decimals, setDecimals] = useState("18");
  const [valueEth, setValueEth] = useState("0");
  const [deadline, setDeadline] = useState(defaultPermitDeadline);
  const [nonce, setNonce] = useState("0");
  const [permitName, setPermitName] = useState("Token");
  const [permitVersion, setPermitVersion] = useState("1");
  const [writeTarget, setWriteTarget] = useState("");
  const [writeData, setWriteData] = useState("0x");

  const preview = useMemo(() => {
    try {
      const parsedDecimals = Number(decimals);
      const parsedAmount = parseUnits(amount || "0", parsedDecimals);
      const parsedEthValue = parseEther(valueEth || "0");

      if (previewType === "approve") {
        if (!isHexAddress(tokenAddress) || !isHexAddress(spender)) {
          return { error: "Approve 预览需要有效 token 和 spender 地址。" };
        }

        return {
          action: "approve",
          chainId,
          txRequest: {
            to: tokenAddress,
            data: encodeFunctionData({
              abi: erc20Abi,
              functionName: "approve",
              args: [toAddress(spender), parsedAmount],
            }),
            value: "0",
          },
        };
      }

      if (previewType === "transfer") {
        if (!isHexAddress(tokenAddress) || !isHexAddress(to)) {
          return { error: "Transfer 预览需要有效 token 和 to 地址。" };
        }

        return {
          action: "transfer",
          chainId,
          txRequest: {
            to: tokenAddress,
            data: encodeFunctionData({
              abi: erc20Abi,
              functionName: "transfer",
              args: [toAddress(to), parsedAmount],
            }),
            value: "0",
          },
        };
      }

      if (previewType === "permit") {
        if (
          !isHexAddress(tokenAddress) ||
          !isHexAddress(owner) ||
          !isHexAddress(spender)
        ) {
          return { error: "Permit 预览需要有效 token / owner / spender 地址。" };
        }

        return {
          action: "permit",
          chainId,
          signTypedData: {
            domain: {
              name: permitName,
              version: permitVersion,
              chainId,
              verifyingContract: tokenAddress,
            },
            primaryType: "Permit",
            types: {
              Permit: [
                { name: "owner", type: "address" },
                { name: "spender", type: "address" },
                { name: "value", type: "uint256" },
                { name: "nonce", type: "uint256" },
                { name: "deadline", type: "uint256" },
              ],
            },
            message: {
              owner,
              spender,
              value: parsedAmount.toString(),
              nonce,
              deadline,
            },
          },
        };
      }

      if (!isHexAddress(writeTarget) || !/^0x([a-fA-F0-9]{2})*$/.test(writeData)) {
        return { error: "Contract write 预览需要有效 target 地址和 calldata(hex)。" };
      }

      return {
        action: "contractWrite",
        chainId,
        txRequest: {
          to: writeTarget,
          data: writeData,
          value: parsedEthValue.toString(),
        },
      };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : "预览参数无效。",
      };
    }
  }, [
    amount,
    chainId,
    deadline,
    decimals,
    nonce,
    owner,
    permitName,
    permitVersion,
    previewType,
    spender,
    to,
    tokenAddress,
    valueEth,
    writeData,
    writeTarget,
  ]);

  return (
    <section className="rounded-xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0f151d]">
      <h2 className="text-base font-semibold">交易 / 签名预览</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        支持 `approve`、`permit`、`transfer`、`contract write` 的离线预览，不广播交易。
      </p>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <label className="text-sm">
          类型
          <select
            value={previewType}
            onChange={(event) => setPreviewType(event.target.value as PreviewType)}
            className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm dark:border-white/10"
          >
            <option value="approve">approve</option>
            <option value="permit">permit</option>
            <option value="transfer">transfer</option>
            <option value="contractWrite">contract write</option>
          </select>
        </label>

        <label className="text-sm">
          Chain ID
          <input
            value={chainId}
            readOnly
            className="mt-1 w-full rounded-md border border-black/10 bg-black/[0.03] px-3 py-2 text-sm dark:border-white/10 dark:bg-white/[0.04]"
          />
        </label>
      </div>

      {(previewType === "approve" || previewType === "transfer" || previewType === "permit") && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="text-sm">
            Token Address
            <input
              value={tokenAddress}
              onChange={(event) => setTokenAddress(event.target.value.trim())}
              placeholder="0x..."
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 font-mono text-sm dark:border-white/10"
            />
          </label>
          <label className="text-sm">
            Amount
            <input
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm dark:border-white/10"
            />
          </label>
          <label className="text-sm">
            Decimals
            <input
              value={decimals}
              onChange={(event) => setDecimals(event.target.value)}
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm dark:border-white/10"
            />
          </label>
        </div>
      )}

      {(previewType === "approve" || previewType === "permit") && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="text-sm">
            Spender
            <input
              value={spender}
              onChange={(event) => setSpender(event.target.value.trim())}
              placeholder="0x..."
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 font-mono text-sm dark:border-white/10"
            />
          </label>
        </div>
      )}

      {previewType === "transfer" && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="text-sm">
            To
            <input
              value={to}
              onChange={(event) => setTo(event.target.value.trim())}
              placeholder="0x..."
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 font-mono text-sm dark:border-white/10"
            />
          </label>
        </div>
      )}

      {previewType === "permit" && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="text-sm">
            Owner
            <input
              value={owner}
              onChange={(event) => setOwner(event.target.value.trim())}
              placeholder="0x..."
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 font-mono text-sm dark:border-white/10"
            />
          </label>
          <label className="text-sm">
            Nonce
            <input
              value={nonce}
              onChange={(event) => setNonce(event.target.value)}
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm dark:border-white/10"
            />
          </label>
          <label className="text-sm">
            Deadline (unix)
            <input
              value={deadline}
              onChange={(event) => setDeadline(event.target.value)}
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm dark:border-white/10"
            />
          </label>
          <label className="text-sm">
            Permit Name
            <input
              value={permitName}
              onChange={(event) => setPermitName(event.target.value)}
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm dark:border-white/10"
            />
          </label>
          <label className="text-sm">
            Permit Version
            <input
              value={permitVersion}
              onChange={(event) => setPermitVersion(event.target.value)}
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm dark:border-white/10"
            />
          </label>
        </div>
      )}

      {previewType === "contractWrite" && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="text-sm">
            Target Contract
            <input
              value={writeTarget}
              onChange={(event) => setWriteTarget(event.target.value.trim())}
              placeholder="0x..."
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 font-mono text-sm dark:border-white/10"
            />
          </label>
          <label className="text-sm">
            {nativeSymbol} Value
            <input
              value={valueEth}
              onChange={(event) => setValueEth(event.target.value)}
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 text-sm dark:border-white/10"
            />
          </label>
          <label className="text-sm md:col-span-2">
            Calldata
            <textarea
              value={writeData}
              onChange={(event) => setWriteData(event.target.value.trim())}
              rows={4}
              className="mt-1 w-full rounded-md border border-black/10 bg-transparent px-3 py-2 font-mono text-sm dark:border-white/10"
            />
          </label>
        </div>
      )}

      <div className="mt-4 rounded-md border border-black/10 bg-black/[0.02] p-3 dark:border-white/10 dark:bg-white/[0.04]">
        <p className="text-xs font-medium uppercase text-foreground/55">Preview</p>
        <pre className="mt-2 overflow-x-auto text-xs">
          {JSON.stringify(preview, null, 2)}
        </pre>
      </div>
    </section>
  );
}
