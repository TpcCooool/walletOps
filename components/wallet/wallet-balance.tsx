/**
 * WalletBalance — 钱包余额展示组件
 * WalletBalance — wallet balance display component
 *
 * 基于 wagmi 查询指定钱包地址的原生代币余额（如 ETH、BNB、MATIC 等），并格式化显示。
 * Queries the native token balance (e.g. ETH, BNB, MATIC, etc.) of a specified
 * wallet address based on wagmi, and formats it for display.
 *
 * 主要用途：
 * Primarily used for:
 *  1. 钱包列表页展示各关注钱包的原生代币余额
 *     Wallet list page displaying native token balances for each watched wallet
 *  2. 仪表盘概览中显示钱包资产
 *     Displaying wallet assets in dashboard overview
 *  3. 支持加载中 / 错误 / 正常三种状态渲染
 *     Supports rendering of three states: loading / error / normal
 */

"use client";

import { useBalance, useChainId } from "wagmi";
import { formatEther } from "viem";
import { getNativeCurrencySymbolByChainId } from "@/lib/chains";

/**
 * WalletBalance 渲染函数 — 钱包余额组件渲染
 * WalletBalance render function — wallet balance component rendering
 *
 * 查询并展示指定钱包地址的原生代币余额，状态管理：
 * Queries and displays the native token balance of a specified wallet address, with state management:
 *  - 加载状态(isLoading): 显示脉冲动画的 "Loading..." 文本
 *    Loading state (isLoading): displays pulsing "Loading..." text
 *  - 错误状态(isError): 显示红色 "Error" 文本
 *    Error state (isError): displays red "Error" text
 *  - 正常状态: 将 wei 单位的余额格式化为 4 位小数，并附加代币符号
 *    Normal state: formats wei unit balance to 4 decimal places, appends token symbol
 *
 * 余额格式化逻辑：
 * Balance formatting logic:
 *  1. 如 wagmi 返回数据：使用 formatEther 将 wei 转为 ETH 单位，保留 4 位小数，使用返回的 symbol
 *     If wagmi returns data: uses formatEther to convert wei to ETH unit,
 *     keeps 4 decimals, uses returned symbol
 *  2. 如无数据（fallback）：显示 "0.0000 + 链原生代币符号"
 *     If no data (fallback): displays "0.0000 + chain native token symbol"
 *
 * @param {Object} props - 组件属性对象 / Component props object
 * @param {`0x${string}`} props.address - 要查询余额的钱包地址（必须以 0x 开头）
 *                                         Wallet address to query balance (must start with 0x)
 */
export function WalletBalance({ address }: { address: `0x${string}` }) {
  const chainId = useChainId();
  const nativeSymbol = getNativeCurrencySymbolByChainId(chainId);
  const { data, isError, isLoading } = useBalance({
    address,
  });

  if (isLoading) return <span className="animate-pulse text-muted-foreground">Loading...</span>;
  if (isError) return <span className="text-red-500">Error</span>;

  return (
    <span>
      {data
        ? `${Number(formatEther(data.value)).toFixed(4)} ${data.symbol}`
        : `0.0000 ${nativeSymbol}`}
    </span>
  );
}
