/**
 * 授权扫描与撤销的 UI 决策模块 — 纯函数形式的界面行为规则
 * Approval Scan & Revoke UI Decisions — UI behavior rules expressed as pure functions
 *
 * 该模块把授权页面上两条最容易出错的界面规则抽成可单测的纯函数，
 * 避免它们散落在组件内部而无法验证：
 * This module extracts the two most error-prone interface rules of the approvals page into
 * unit-testable pure functions, keeping them out of the component where they cannot be verified:
 *
 *  1. 扫描范围：known 模式扫描整个 watchlist；history 模式只扫描用户显式点击的那一个钱包，
 *     避免一次点击按 watchlist 数量重复消耗配额。
 *     Scan scope: known mode scans the entire watchlist; history mode scans only the single wallet
 *     the user explicitly clicked, so one click never consumes quota once per watchlist entry.
 *  2. 撤销前置校验：只有当扫描所用的 owner 与 chainId 均与当前连接钱包一致时才允许撤销，
 *     防止在错误链或错误账户上发起 approve(spender, 0)。
 *     Revoke preconditions: revocation is permitted only when the scanned owner and chainId both
 *     match the currently connected wallet, preventing approve(spender, 0) on the wrong chain or account.
 */

export type ApprovalScanMode = "known" | "history";

export function selectApprovalScanWallets<T extends { address: string }>(
  wallets: readonly T[],
  mode: ApprovalScanMode,
  historyTargetAddress?: string,
): T[] {
  if (mode === "known") {
    return [...wallets];
  }
  if (!historyTargetAddress) {
    return [];
  }

  const normalizedTarget = historyTargetAddress.toLowerCase();
  const targetWallet = wallets.find(
    (wallet) => wallet.address.toLowerCase() === normalizedTarget,
  );
  return targetWallet ? [targetWallet] : [];
}

export function canRevokeScannedApproval({
  scannedOwner,
  connectedOwner,
  scannedChainId,
  connectedChainId,
}: {
  scannedOwner: string;
  connectedOwner: string | undefined;
  scannedChainId: number;
  connectedChainId: number;
}): boolean {
  return (
    typeof connectedOwner === "string" &&
    scannedOwner.toLowerCase() === connectedOwner.toLowerCase() &&
    scannedChainId === connectedChainId
  );
}

export function createApprovalRevokeRequest({
  scannedOwner,
  connectedOwner,
  scannedChainId,
  connectedChainId,
  tokenAddress,
  spender,
}: {
  scannedOwner: string;
  connectedOwner: string | undefined;
  scannedChainId: number;
  connectedChainId: number;
  tokenAddress: string;
  spender: string;
}): { chainId: number; address: string; spender: string } | null {
  if (
    !canRevokeScannedApproval({
      scannedOwner,
      connectedOwner,
      scannedChainId,
      connectedChainId,
    })
  ) {
    return null;
  }

  return {
    chainId: scannedChainId,
    address: tokenAddress,
    spender,
  };
}
