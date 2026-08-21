import { beforeEach, describe, expect, it } from "vitest";
import { scoreTokenRisk } from "@/lib/token-risk";

describe("scoreTokenRisk", () => {
  beforeEach(() => {
    delete process.env.TOKEN_RISK_BLACKLIST;
  });

  it("marks known spam contracts as spam", () => {
    const risk = scoreTokenRisk(
      {
        contractAddress: "0x0000000000000000000000000000000000000000",
        name: "Unknown Token",
        symbol: "UNKNOWN",
      },
      56,
    );

    expect(risk.riskLevel).toBe("spam");
    expect(risk.riskReasons[0]).toContain("Invalid token address");
  });

  it("marks promotional airdrop names as spam", () => {
    const risk = scoreTokenRisk(
      {
        contractAddress: "0x0000000000000000000000000000000000000001",
        name: "Free spins!!!",
        symbol: "SPIN",
      },
      56,
    );

    expect(risk.riskLevel).toBe("spam");
    expect(risk.riskReasons).toContain(
      "Name or symbol contains common airdrop/phishing wording.",
    );
  });

  it("marks Chinese phishing wording as spam", () => {
    const risk = scoreTokenRisk(
      {
        contractAddress: "0x0000000000000000000000000000000000000002",
        name: "免费领取空投奖励",
        symbol: "CLAIM",
      },
      56,
    );

    expect(risk.riskLevel).toBe("spam");
  });

  it("marks major-brand references from unverified contracts as warning", () => {
    const risk = scoreTokenRisk(
      {
        contractAddress: "0x0000000000000000000000000000000000000003",
        name: "Tether USD",
        symbol: "USDT",
      },
      56,
    );

    expect(risk.riskLevel).toBe("warning");
    expect(risk.riskReasons[0]).toContain("major asset brand");
  });

  it("does not warn verified major BNB Chain token contracts", () => {
    const risk = scoreTokenRisk(
      {
        contractAddress: "0x55d398326f99059fF775485246999027B3197955",
        name: "Tether USD",
        symbol: "USDT",
      },
      56,
    );

    expect(risk.riskLevel).toBe("safe");
    expect(risk.riskReasons).toEqual([]);
  });

  it("does not warn the verified Ethereum USDT contract", () => {
    const risk = scoreTokenRisk(
      {
        contractAddress: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
        name: "Tether USD",
        symbol: "USDT",
      },
      1,
    );

    expect(risk.riskLevel).toBe("safe");
    expect(risk.riskReasons).toEqual([]);
  });

  it("marks noisy and unusually long names as spam", () => {
    const risk = scoreTokenRisk(
      {
        contractAddress: "0x0000000000000000000000000000000000000004",
        name: "Very Very Very Very Very Very Very Very Long Token Name!!!",
        symbol: "LONG!!!",
      },
      56,
    );

    expect(risk.riskLevel).toBe("spam");
  });

  it("warns when promotional punctuation is the only suspicious signal", () => {
    const risk = scoreTokenRisk(
      {
        contractAddress: "0x0000000000000000000000000000000000000008",
        name: "Example Token!!!",
        symbol: "EXT",
      },
      56,
    );

    expect(risk.riskLevel).toBe("warning");
    expect(risk.riskReasons).toContain(
      "Name or symbol uses suspicious promotional punctuation.",
    );
  });

  it("warns when the symbol is numeric-only", () => {
    const risk = scoreTokenRisk(
      {
        contractAddress: "0x0000000000000000000000000000000000000009",
        name: "Example Token",
        symbol: "12345",
      },
      56,
    );

    expect(risk.riskLevel).toBe("warning");
    expect(risk.riskReasons).toContain(
      "Symbol does not look like a normal ERC20 ticker.",
    );
  });

  it("allows ordinary tokens without suspicious signals", () => {
    const risk = scoreTokenRisk(
      {
        contractAddress: "0x0000000000000000000000000000000000000005",
        name: "Example Token",
        symbol: "EXT",
      },
      56,
    );

    expect(risk.riskLevel).toBe("safe");
    expect(risk.riskReasons).toEqual([]);
  });

  it("warns on common impersonation names from unverified contracts", () => {
    const risk = scoreTokenRisk(
      {
        contractAddress: "0x0000000000000000000000000000000000000007",
        name: "比特币",
        symbol: "BSC-Coin",
      },
      56,
    );

    expect(risk.riskLevel).toBe("warning");
    expect(risk.riskReasons[0]).toContain("major asset brand");
  });

  it("supports configured spam contracts", () => {
    process.env.TOKEN_RISK_BLACKLIST =
      "56:0x0000000000000000000000000000000000000006:Manual blacklist";

    const risk = scoreTokenRisk(
      {
        contractAddress: "0x0000000000000000000000000000000000000006",
        name: "Example Token",
        symbol: "EXT",
      },
      56,
    );

    expect(risk.riskLevel).toBe("spam");
    expect(risk.riskReasons).toEqual(["Manual blacklist"]);
  });
});
