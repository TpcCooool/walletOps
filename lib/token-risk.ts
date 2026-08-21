/**
 * 代币风险评分模块 — 基于规则的垃圾/风险代币检测
 * Token Risk Scoring Module — Rule-based spam/risky token detection
 *
 * 该模块实现了一套轻量级的代币风险评估规则系统，用于在钱包余额列表、
 * 代币转账记录等场景中快速识别潜在的垃圾币（spam / airdrop 钓鱼）和高风险代币，
 * 避免用户被伪装成知名品牌或包含钓鱼链接的假代币误导。
 * This module implements a lightweight token risk evaluation rule system, used in
 * wallet balance lists, token transfer records and similar scenarios to quickly
 * identify potential spam tokens (spam / airdrop phishing) and high-risk tokens,
 * preventing users from being misled by fake tokens impersonating well-known
 * brands or containing phishing links.
 *
 * 评估算法：
 * Evaluation algorithm:
 *  - 硬编码黑名单合约 → 直接判定 spam（如 0x00...0000 等无效地址占位）
 *    Hardcoded blacklist contracts → directly mark as spam (e.g. placeholders like 0x00...0000)
 *  - 环境变量 TOKEN_RISK_BLACKLIST → 运维可动态追加黑名单
 *    Env var TOKEN_RISK_BLACKLIST → ops can dynamically append blacklist
 *  - 硬编码可信品牌合约白名单 → 直接判定 safe（USDT/USDC/WETH/DAI/WBTC 等）
 *    Hardcoded trusted brand contract whitelist → directly mark as safe (USDT/USDC/WETH/DAI/WBTC etc.)
 *  - 关键词 + 符号特征评分（每命中一条 +1 或 +2）：
 *    Keyword + symbol feature scoring (+1 or +2 per hit):
 *      score >= 2 → spam
 *      score == 1 → warning
 *      score == 0 → safe
 *
 * 判定等级：safe（安全）/ warning（可疑）/ spam（垃圾）
 * Decision levels: safe (secure) / warning (suspicious) / spam (garbage)
 */

import { getAddress, isAddress } from "viem";

/**
 * 代币风险等级类型 — 三级分类
 * Token Risk Level Type — Three-tier classification
 *
 *  - "safe":    无风险提示，正常展示
 *               No risk hints, display normally
 *  - "warning": 有可疑特征，建议展示黄色/橙色徽章或提示
 *               Has suspicious features, recommend showing yellow/orange badge or hint
 *  - "spam":    明确为垃圾币，建议折叠或隐藏
 *               Definitely spam token, recommend collapsing or hiding
 */
export type TokenRiskLevel = "safe" | "warning" | "spam";

/**
 * 代币风险评估输入类型 — 评分所需的最小字段集合
 * Token Risk Evaluation Input Type — Minimum field set required for scoring
 *
 * @property contractAddress 代币合约地址（任意大小写均可，内部自动标准化）
 *                           Token contract address (any case; internally auto-normalized)
 * @property name            代币名称（name() 返回值）
 *                           Token name (return value of name())
 * @property symbol          代币符号（symbol() 返回值）
 *                           Token symbol (return value of symbol())
 */
export type TokenRiskInput = {
  contractAddress: string;
  name: string;
  symbol: string;
};

/**
 * 代币风险评估结果类型 — 等级 + 判定理由
 * Token Risk Evaluation Result Type — Level + decision reasons
 *
 * @property riskLevel   综合判定的风险等级
 *                       Overall decided risk level
 * @property riskReasons 命中的所有风险理由描述（英文，可直接展示给用户或作为 i18n key）
 *                       All matched risk reason descriptions (English, can be shown directly to users or used as i18n keys)
 */
export type TokenRisk = {
  riskLevel: TokenRiskLevel;
  riskReasons: string[];
};

/**
 * 空投/钓鱼关键词正则（英文）— 命中直接 +2 分
 * Airdrop/Phishing Keyword Regex (English) — Direct +2 points on match
 *
 * 涵盖：免费领取、奖励、送礼、旋转转盘、外部链接（http/www/.com）、
 *       Telegram 群组、预售、代金券、中奖等典型垃圾币话术。
 * Covers: free claim, reward, gifts, spin wheel, external links (http/www/.com),
 *         Telegram groups, presale, vouchers, winners and other typical spam phrases.
 */
const riskyKeywordPattern =
  /free|claim|airdrop|gift|spin|reward|visit|http|www|\.com|t\.me|bonus|giveaway|presale|voucher|winner|prize/i;

/**
 * 空投/钓鱼关键词正则（中文）— 命中直接 +2 分
 * Airdrop/Phishing Keyword Regex (Chinese) — Direct +2 points on match
 *
 * 涵盖：免费、领取、空投、点击链接、赠送、官方联系客服、中奖、彩金、福利等话术。
 * Covers: 免费, 领取, 空投, 点击链接, 赠送, 官方联系客服, 中奖, 彩金, 福利 etc.
 */
const riskyChineseKeywordPattern =
  /免费|领取|空投|点击|链接|奖励|赠送|官方|联系|客服|中奖|大奖|彩金|福利/;

/**
 * 可疑促销标点符号正则 — 命中 +1 分
 * Suspicious Promotional Punctuation Regex — +1 point on match
 *
 * 两个以上的 !?*.~ 或任何星花符号（★☆❤）都是垃圾代币常见的标题党写法。
 * Two or more !?*.~ or any star/heart symbols (★☆❤) are common clickbait tactics in spam tokens.
 */
const noisyPunctuationPattern = /[!?*.~★☆❤]{2,}|[★☆❤]/;

/**
 * 纯数字符号正则 — 命中 +1 分
 * Pure Numeric Symbol Regex — +1 point on match
 *
 * 正常代币 symbol 通常为字母组合（如 ETH、UNI），全纯数字的 symbol 很可疑。
 * Normal token symbols are typically letter combos (e.g. ETH, UNI); all-number symbols are suspicious.
 */
const numericSymbolPattern = /^\d+$/;

/**
 * 主流品牌碰瓷关键词正则 — 命中 +1 分
 * Mainstream Brand Impersonation Keyword Regex — +1 point on match
 *
 * 检测代币名称/符号是否冒充 USDT/USDC/BNB/ETH/BTC/DAI/UNI/CAKE/GPT/比特币 等，
 * 提醒用户务必校验合约地址是否真的来自白名单。
 * Detects whether token name/symbol impersonates USDT/USDC/BNB/ETH/BTC/DAI/UNI/CAKE/GPT/比特币 etc.,
 * reminding users to verify the contract address is truly from the whitelist.
 */
const mainstreamBrandPattern = /\b(USDT|USDC|BNB|WBNB|BSC|ETH|WETH|BTC|WBTC|DAI|UNI|CAKE|GPT|CHATGPT|OPENAI)\b|bitcoin|binance|ethereum|比特币/i;

/**
 * 硬编码已知垃圾代币合约地址黑名单 — 按 chainId 分组
 * Hardcoded Known Spam Token Contract Address Blacklist — Grouped by chainId
 *
 * 结构：Record<chainId, Record<address_lowercase, reason>>
 * Structure: Record<chainId, Record<address_lowercase, reason>>
 *
 * 目前仅包含 BSC(56) 上常见的 0x00...0000 无效占位地址，
 * 可根据运营观察继续追加。
 * Currently only contains the common 0x00...0000 invalid placeholder address on BSC(56),
 * more can be appended based on operational observations.
 */
const knownSpamTokenContracts: Record<number, Record<string, string>> = {
  56: {
    "0x0000000000000000000000000000000000000000": "Invalid token address used by spam balance records.",
  },
};

/**
 * 硬编码已验证主流品牌合约地址白名单 — 按 chainId 分组
 * Hardcoded Verified Mainstream Brand Contract Address Whitelist — Grouped by chainId
 *
 * 命中该白名单的地址会直接返回 { safe, [] }，不再执行关键词评分，
 * 因此即使名称/符号命中了 mainstreamBrandPattern 也不会误报。
 * Addresses hitting this whitelist directly return { safe, [] }, skipping keyword scoring,
 * so even if name/symbol matches mainstreamBrandPattern there will be no false positive.
 *
 * 目前覆盖：
 * Currently covers:
 *  - 主网 1: USDT、USDC、WETH、DAI、WBTC
 *    Mainnet 1: USDT, USDC, WETH, DAI, WBTC
 *  - BSC 56: USDT、USDC、WBNB、DAI
 *    BSC 56: USDT, USDC, WBNB, DAI
 */
const verifiedBrandContracts: Record<number, Set<string>> = {
  1: new Set([
    "0xdac17f958d2ee523a2206206994597c13d831ec7",
    "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",
    "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2",
    "0x6b175474e89094c44da98b954eedeac495271d0f",
    "0x2260fac5e5542a773aa44fbcfedf7c193bc2c599",
  ]),
  56: new Set([
    "0x55d398326f99059ff775485246999027b3197955",
    "0x8ac76a51cc950d37e078fdacab0661d60f4dc7d",
    "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c",
    "0x1af3f329e8be154074d8769d1ffa4ee058b1dbc3",
  ]),
};

/**
 * 标准化地址为小写（内部工具）
 * Normalize Address to Lowercase (internal helper)
 *
 * 调用 viem isAddress 校验，合法地址则走 getAddress 转为 checksum 后再 toLowerCase，
 * 非法地址返回 null（避免非法字符串参与黑名单匹配）。
 * Validates via viem isAddress; for valid addresses convert to checksum via getAddress
 * then toLowerCase. Invalid addresses return null (prevents malformed strings from
 * participating in blacklist matching).
 *
 * @param address 原始地址字符串
 *                Raw address string
 * @returns 全小写合法地址字符串；或 null（非法地址）
 *          All-lowercase valid address string; or null (invalid address)
 */
function normalizeAddress(address: string) {
  return isAddress(address) ? getAddress(address).toLowerCase() : null;
}

/**
 * 判断字符串是否几乎全部为符号字符 — 命中 +1 分（代币符号判定辅助）
 * Check if String Consists Almost Entirely of Symbol Characters — +1 point (symbol evaluation helper)
 *
 * 算法：过滤掉空白后，统计其中字母+数字的可见字符数量，如果数量为 0 → 认为全是符号。
 * Algorithm: after stripping whitespace, count visible alphanumeric chars; if count is 0 → treat as all symbols.
 *
 * 支持 Unicode Letter/Number 类别，所以对中文字符也不会误判。
 * Supports Unicode Letter/Number categories, so Chinese characters won't be falsely flagged.
 *
 * @param value 待检测的 symbol 字符串
 *              Symbol string to check
 * @returns true = 几乎全是符号，高度可疑
 *          true = almost entirely symbols, highly suspicious
 */
function hasMostlySymbols(value: string) {
  const visibleChars = Array.from(value.trim()).filter((char) => /\S/u.test(char));
  if (visibleChars.length === 0) {
    return false;
  }

  const alphaNumericChars = visibleChars.filter((char) => /[\p{L}\p{N}]/u.test(char));
  return alphaNumericChars.length === 0;
}

/**
 * 解析环境变量中的动态黑名单配置
 * Parse Dynamic Blacklist Configuration from Environment Variable
 *
 * 配置格式（逗号分隔多条，每条格式 `chainId:address:reason`，reason 可省略）：
 * Config format (comma-separated multiple entries; each entry format
 * `chainId:address:reason`, reason can be omitted):
 *   TOKEN_RISK_BLACKLIST="1:0xabc...:Phishing token,56:0xdef..."
 *
 * 解析失败的条目（chainId 非整数 / address 非法）会被跳过，不会中断整体流程。
 * Entries that fail parsing (non-integer chainId / invalid address) are skipped,
 * the whole process is not interrupted.
 *
 * @returns Map<`${chainId}:${address}`, reason> 结构的动态黑名单
 *          Dynamic blacklist in Map<`${chainId}:${address}`, reason> structure
 */
function getConfiguredSpamContracts() {
  const rawValue = process.env.TOKEN_RISK_BLACKLIST?.trim();

  if (!rawValue) {
    return new Map<string, string>();
  }

  const entries: Array<readonly [string, string]> = [];

  for (const item of rawValue.split(",")) {
    const [chainIdInput, addressInput, ...reasonParts] = item.trim().split(":");
    const chainId = Number(chainIdInput);
    const address = normalizeAddress(addressInput ?? "");

    if (!Number.isInteger(chainId) || !address) {
      continue;
    }

    entries.push([
      `${chainId}:${address}`,
      reasonParts.join(":").trim() || "Configured spam token contract.",
    ]);
  }

  return new Map(entries);
}

/**
 * 综合评估代币风险 — 核心评分入口
 * Comprehensive Token Risk Evaluation — Core scoring entrypoint
 *
 * 判定顺序（严格按此，命中短路径时直接 return）：
 * Decision order (strictly follows this; early return on short-circuit matches):
 *  1. 环境变量黑名单 → spam
 *     Env var blacklist → spam
 *  2. 硬编码 knownSpamTokenContracts → spam
 *     Hardcoded knownSpamTokenContracts → spam
 *  3. 硬编码 verifiedBrandContracts → safe
 *     Hardcoded verifiedBrandContracts → safe
 *  4. 累积式关键词/特征评分（+1 或 +2 每次命中）
 *     Cumulative keyword/feature scoring (+1 or +2 per hit)
 *
 * score 映射：
 * Score mapping:
 *  - score >= 2 → spam
 *  - score == 1 → warning
 *  - score == 0 → safe
 *
 * @param token   待评估代币的基础信息（合约地址 + 名称 + 符号）
 *                Basic info of token to evaluate (contract address + name + symbol)
 * @param chainId 目标链 ID，用于查询链相关的黑名单/白名单
 *                Target chain ID, used to look up chain-specific blacklist/whitelist
 * @returns 风险评估结果：等级 + 命中理由数组（safe 时数组为空）
 *          Risk evaluation result: level + array of matched reasons (empty array when safe)
 */
export function scoreTokenRisk(token: TokenRiskInput, chainId: number): TokenRisk {
  const address = normalizeAddress(token.contractAddress);
  const tokenName = token.name.trim();
  const tokenSymbol = token.symbol.trim();
  const label = `${tokenName} ${tokenSymbol}`.trim();
  const configuredSpamContracts = getConfiguredSpamContracts();

  if (address) {
    const configuredReason = configuredSpamContracts.get(`${chainId}:${address}`);
    if (configuredReason) {
      return { riskLevel: "spam", riskReasons: [configuredReason] };
    }

    const blacklistReason = knownSpamTokenContracts[chainId]?.[address];
    if (blacklistReason) {
      return { riskLevel: "spam", riskReasons: [blacklistReason] };
    }

    if (verifiedBrandContracts[chainId]?.has(address)) {
      return { riskLevel: "safe", riskReasons: [] };
    }
  }

  const reasons: string[] = [];
  let score = 0;

  if (riskyKeywordPattern.test(label) || riskyChineseKeywordPattern.test(label)) {
    score += 2;
    reasons.push("Name or symbol contains common airdrop/phishing wording.");
  }

  if (noisyPunctuationPattern.test(label)) {
    score += 1;
    reasons.push("Name or symbol uses suspicious promotional punctuation.");
  }

  if (numericSymbolPattern.test(tokenSymbol) || hasMostlySymbols(tokenSymbol)) {
    score += 1;
    reasons.push("Symbol does not look like a normal ERC20 ticker.");
  }

  if (tokenName.length + tokenSymbol.length > 60) {
    score += 1;
    reasons.push("Name and symbol are unusually long for a normal ERC20 token.");
  }

  if (mainstreamBrandPattern.test(label)) {
    score += 1;
    reasons.push("Token name references a major asset brand; verify the contract address.");
  }

  if (score >= 2) {
    return { riskLevel: "spam", riskReasons: reasons };
  }

  if (score === 1) {
    return { riskLevel: "warning", riskReasons: reasons };
  }

  return { riskLevel: "safe", riskReasons: [] };
}
