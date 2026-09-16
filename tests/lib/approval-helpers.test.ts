import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getKnownSpenders,
  getMaxApprovalTokens,
  getRiskLevel,
} from "@/lib/approval-helpers";
import type { AlchemySupportedChainId } from "@/lib/alchemy-token-api";

const permit2 = "0x000000000022D473030F116dDEE9F6B43aC78BA3";

const chainSpenders: Array<{
  chainId: AlchemySupportedChainId;
  expected: Array<{ address: string; label: string }>;
}> = [
  {
    chainId: 1,
    expected: [
      {
        address: "0xE592427A0AEce92De3Edee1F18E0157C05861564",
        label: "Uniswap V3 SwapRouter",
      },
      {
        address: "0xEf1c6E67703c7BD7107eed8303Fbe6EC2554BF6B",
        label: "Uniswap Universal Router",
      },
      {
        address: "0x1111111254EEB25477B68fb85Ed929f73A960582",
        label: "1inch Aggregation Router v5",
      },
    ],
  },
  {
    chainId: 8453,
    expected: [
      {
        address: "0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45",
        label: "Uniswap V3 SwapRouter02",
      },
    ],
  },
  {
    chainId: 42161,
    expected: [
      {
        address: "0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45",
        label: "Uniswap V3 SwapRouter02",
      },
      {
        address: "0x1111111254EEB25477B68fb85Ed929f73A960582",
        label: "1inch Aggregation Router v5",
      },
    ],
  },
  {
    chainId: 10,
    expected: [
      {
        address: "0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45",
        label: "Uniswap V3 SwapRouter02",
      },
      {
        address: "0x1111111254EEB25477B68fb85Ed929f73A960582",
        label: "1inch Aggregation Router v5",
      },
    ],
  },
  {
    chainId: 137,
    expected: [
      {
        address: "0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45",
        label: "Uniswap V3 SwapRouter02",
      },
      {
        address: "0x1111111254EEB25477B68fb85Ed929f73A960582",
        label: "1inch Aggregation Router v5",
      },
    ],
  },
  {
    chainId: 56,
    expected: [
      {
        address: "0x10ED43C718714eb63d5aA57B78B54704E256024E",
        label: "PancakeSwap V2 Router",
      },
      {
        address: "0x13f4EA83D0bd40E75C8222255bc855a974568Dd4",
        label: "PancakeSwap V3 SmartRouter",
      },
      {
        address: "0x1111111254EEB25477B68fb85Ed929f73A960582",
        label: "1inch Aggregation Router v5",
      },
    ],
  },
];

describe("approval helpers", () => {
  const originalConfiguredSpenders = process.env.APPROVAL_KNOWN_SPENDERS;

  beforeEach(() => {
    delete process.env.APPROVAL_KNOWN_SPENDERS;
  });

  afterEach(() => {
    if (originalConfiguredSpenders === undefined) {
      delete process.env.APPROVAL_KNOWN_SPENDERS;
    } else {
      process.env.APPROVAL_KNOWN_SPENDERS = originalConfiguredSpenders;
    }
  });

  it.each(chainSpenders)(
    "returns Permit2 and the chain registry for chain $chainId",
    ({ chainId, expected }) => {
      const spenders = getKnownSpenders(chainId);
      const labelsByAddress = new Map(
        spenders.map((spender) => [
          spender.address.toLowerCase(),
          spender.label,
        ]),
      );

      expect(spenders).toHaveLength(expected.length + 1);
      expect(labelsByAddress.get(permit2.toLowerCase())).toBe(
        "Uniswap Permit2",
      );

      for (const spender of expected) {
        expect(labelsByAddress.get(spender.address.toLowerCase())).toBe(
          spender.label,
        );
      }
    },
  );

  it("keeps valid configured spenders and deduplicates addresses case-insensitively", () => {
    const custom = "0x000000000000000000000000000000000000bEEF";
    process.env.APPROVAL_KNOWN_SPENDERS = [
      `${permit2.toLowerCase()}:Configured Permit2`,
      `${custom.toLowerCase()}:Custom Safe`,
      "not-an-address:Invalid",
      "0x1234:Also invalid",
    ].join(",");

    const spenders = getKnownSpenders(1);
    const permit2Matches = spenders.filter(
      (spender) => spender.address.toLowerCase() === permit2.toLowerCase(),
    );

    expect(permit2Matches).toEqual([
      expect.objectContaining({ label: "Configured Permit2" }),
    ]);
    expect(spenders).toContainEqual(
      expect.objectContaining({
        address: custom,
        label: "Custom Safe",
      }),
    );
    expect(spenders.some((spender) => spender.label === "Invalid")).toBe(false);
    expect(spenders.some((spender) => spender.label === "Also invalid")).toBe(
      false,
    );
  });

  it("classifies 100,000 formatted units as high", () => {
    expect(getRiskLevel(BigInt(1), 99_999.999)).toBe("normal");
    expect(getRiskLevel(BigInt(1), 100_000)).toBe("high");
  });

  it("classifies only uint256 max as unlimited before applying formatted risk", () => {
    const uint256Max = BigInt(
      "0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
    );

    expect(getRiskLevel(uint256Max, 0)).toBe("unlimited");
    expect(getRiskLevel(uint256Max - BigInt(1), 100_000)).toBe("high");
  });

  it.each([undefined, "", "0", "-1", "not-a-number", "Infinity", "12.5"])(
    "uses 25 tokens when APPROVALS_MAX_TOKENS is invalid: %s",
    (configuredValue) => {
      expect(getMaxApprovalTokens(configuredValue)).toBe(25);
    },
  );

  it("uses a configured positive integer token limit", () => {
    expect(getMaxApprovalTokens("12")).toBe(12);
  });

  it.each(["9007199254740992", "1e100"])(
    "uses 25 tokens when APPROVALS_MAX_TOKENS is an unsafe integer: %s",
    (configuredValue) => {
      expect(getMaxApprovalTokens(configuredValue)).toBe(25);
    },
  );
});
