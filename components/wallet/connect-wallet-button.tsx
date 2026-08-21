/**
 * ConnectWalletButton — 钱包连接按钮组件
 * ConnectWalletButton — wallet connect button component
 *
 * 基于 RainbowKit 封装的钱包连接按钮，提供 MetaMask / WalletConnect / Coinbase Wallet 等主流钱包的一键连接功能。
 * Wallet connect button wrapped based on RainbowKit, providing one-click connection
 * for mainstream wallets such as MetaMask / WalletConnect / Coinbase Wallet.
 *
 * 主要用途：
 * Primarily used for:
 *  1. 仪表盘顶部 header 中的钱包连接入口
 *     Wallet connection entry in the dashboard top header
 *  2. 处理 SSR（服务端渲染）与客户端 hydration 的差异，避免水合不匹配
 *     Handles SSR (Server-Side Rendering) and client hydration differences to avoid hydration mismatch
 *  3. 未连接时显示"Connect Wallet"，连接后显示地址/余额/网络切换菜单
 *     Shows "Connect Wallet" when not connected, shows address/balance/network switch menu after connected
 */

"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useIsClient } from "@/hooks/use-is-client";

/**
 * ConnectWalletButton 渲染函数 — 钱包连接按钮渲染
 * ConnectWalletButton render function — wallet connect button rendering
 *
 * 渲染逻辑分两步：
 * Rendering logic has two steps:
 *  1. SSR 阶段 / 客户端未挂载：返回占位骨架框（与真实按钮尺寸一致），防止布局跳动
 *     SSR phase / client not mounted: returns placeholder skeleton frame
 *     (same size as real button) to prevent layout shift
 *  2. 客户端已挂载：渲染 RainbowKit 原生 ConnectButton 组件，包含完整的连接/断开/切换网络功能
 *     Client mounted: renders RainbowKit native ConnectButton component,
 *     including full connect/disconnect/switch network functionality
 *
 * 使用的依赖库：
 * Dependencies used:
 *  - @rainbow-me/rainbowkit: 提供专业的钱包连接 UI 和钱包协议适配
 *    @rainbow-me/rainbowkit: provides professional wallet connection UI and wallet protocol adapters
 *  - useIsClient hook: 判断当前是否运行在浏览器环境，解决 SSR 水合问题
 *    useIsClient hook: determines whether currently running in browser environment, solves SSR hydration issues
 */
export function ConnectWalletButton() {
  const isClient = useIsClient();

  if (!isClient) {
    return (
      <div className="h-10 w-36 rounded-md border border-black/10 bg-black/[0.04] dark:border-white/10 dark:bg-white/[0.06]" />
    );
  }

  return <ConnectButton />;
}
