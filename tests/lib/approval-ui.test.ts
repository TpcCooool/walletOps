import { describe, expect, it } from "vitest";
import {
  createApprovalRevokeRequest,
  canRevokeScannedApproval,
  selectApprovalScanWallets,
} from "@/lib/approval-ui";

const owner = "0x000000000000000000000000000000000000dEaD";
const other = "0x000000000000000000000000000000000000bEEF";

describe("approval UI safety helpers", () => {
  it("targets exactly one watched wallet for an explicit history scan", () => {
    const wallets = [
      { address: owner, label: "Owner" },
      { address: other, label: "Other" },
      { address: "0x000000000000000000000000000000000000cafE", label: "Third" },
      { address: other.toLowerCase(), label: "Duplicate Other" },
    ];

    expect(selectApprovalScanWallets(wallets, "known")).toEqual(wallets);
    expect(selectApprovalScanWallets(wallets, "history", other.toLowerCase())).toEqual([
      wallets[1],
    ]);
    expect(selectApprovalScanWallets(wallets, "history")).toEqual([]);
  });

  it("allows revoke only for the scanned owner on the selected chain", () => {
    expect(
      canRevokeScannedApproval({
        scannedOwner: owner,
        connectedOwner: owner.toLowerCase(),
        scannedChainId: 8453,
        connectedChainId: 8453,
      }),
    ).toBe(true);

    expect(
      canRevokeScannedApproval({
        scannedOwner: owner,
        connectedOwner: other,
        scannedChainId: 8453,
        connectedChainId: 8453,
      }),
    ).toBe(false);
    expect(
      canRevokeScannedApproval({
        scannedOwner: owner,
        connectedOwner: owner,
        scannedChainId: 8453,
        connectedChainId: 1,
      }),
    ).toBe(false);
    expect(
      canRevokeScannedApproval({
        scannedOwner: owner,
        connectedOwner: undefined,
        scannedChainId: 8453,
        connectedChainId: 8453,
      }),
    ).toBe(false);
  });

  it("builds the revoke request from the scan result chain", () => {
    expect(
      createApprovalRevokeRequest({
        scannedOwner: owner,
        connectedOwner: owner,
        scannedChainId: 8453,
        connectedChainId: 8453,
        tokenAddress: other,
        spender: "0x000000000000000000000000000000000000cafE",
      }),
    ).toEqual({
      chainId: 8453,
      address: other,
      spender: "0x000000000000000000000000000000000000cafE",
    });

    expect(
      createApprovalRevokeRequest({
        scannedOwner: owner,
        connectedOwner: owner,
        scannedChainId: 8453,
        connectedChainId: 1,
        tokenAddress: other,
        spender: "0x000000000000000000000000000000000000cafE",
      }),
    ).toBeNull();
  });
});
