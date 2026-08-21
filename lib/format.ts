/**
 * 通用格式化工具模块 — 时间、地址、数字、代币数量的展示格式化
 * General Formatting Utility Module — Display formatting for time, addresses, numbers, token amounts
 *
 * 该模块提供一组面向 UI 展示的纯函数格式化工具，
 * 全部基于标准 Intl API 实现，具备良好的国际化基础（当前默认 locale 为 en）。
 * This module provides a set of pure-function formatting utilities aimed at
 * UI display, all implemented on top of the standard Intl API, with good
 * i18n foundations (default locale currently set to en).
 *
 * 主要功能：
 * Main features:
 *  1. formatDateTime: 毫秒时间戳 → 人类可读的日期 + 时间
 *     formatDateTime: ms timestamp → human-readable date + time
 *  2. shortAddress: EVM 地址 → 6 前缀 + ... + 4 后缀的短格式
 *     shortAddress: EVM address → 6-prefix + ... + 4-suffix short format
 *  3. formatCompactNumber: 大数字 → 紧凑简写（1.2K / 3.4M 等）
 *     formatCompactNumber: large number → compact shorthand (1.2K / 3.4M, etc.)
 *  4. formatTokenAmount: 代币数量字符串 → 保留指定小数位的可读数字
 *     formatTokenAmount: token amount string → readable number with given fractional digits
 */

/**
 * 格式化毫秒时间戳为可读日期时间字符串
 * Format Millisecond Timestamp to Readable Date-Time String
 *
 * 使用 Intl.DateTimeFormat（locale: en，dateStyle: medium, timeStyle: short），
 * 输出形如：`Jan 1, 2024, 2:30 PM`。
 * Uses Intl.DateTimeFormat (locale: en, dateStyle: medium, timeStyle: short),
 * output like: `Jan 1, 2024, 2:30 PM`.
 *
 * @param timestamp 从 epoch 起的毫秒时间戳（Date.now() 返回的就是这种）
 *                  Millisecond timestamp since epoch (what Date.now() returns)
 * @returns 本地化后的日期 + 时间字符串
 *          Localized date + time string
 */
export function formatDateTime(timestamp: number) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp));
}

/**
 * 截断 EVM 地址为短展示格式
 * Shorten an EVM Address for Display
 *
 * 规则：保留前 6 个字符（含 0x）、末尾 4 个字符，中间以 `...` 连接。
 * 输出形如：`0xAb12...Cd34`。
 * Rule: keep first 6 characters (including 0x) and the last 4 characters,
 * join middle with `...`. Output like: `0xAb12...Cd34`.
 *
 * ⚠️ 不会校验地址格式，调用方应在传入前确保是合法地址（否则 slice 行为可能不符合预期）。
 * ⚠️ Does not validate address format; caller should ensure valid address before
 * passing (otherwise slice behavior may not match expectations).
 *
 * @param address 原始 0x 开头的 20 字节地址
 *                Raw 0x-prefixed 20-byte address
 * @returns 短格式地址字符串
 *          Short-format address string
 */
export function shortAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

/**
 * 格式化大数字为紧凑简写形式（适合展示余额、市值等可能非常大的数字）
 * Format Large Numbers in Compact Shorthand (good for showing balances, market caps and other potentially huge numbers)
 *
 * 使用 Intl.NumberFormat 的 `notation: "compact"`，输出如 1.2K、3.45M、1.2B 等。
 * Uses `notation: "compact"` of Intl.NumberFormat, outputs like 1.2K, 3.45M, 1.2B etc.
 *
 * @param value               需要格式化的数字（number 类型）
 *                            The number to format (number type)
 * @param maximumFractionDigits 最多保留多少位小数（默认 2）
 *                            Maximum fractional digits to keep (default 2)
 * @returns 紧凑格式的数字字符串
 *          Compact-format number string
 */
export function formatCompactNumber(value: number, maximumFractionDigits = 2) {
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits,
  }).format(value);
}

/**
 * 格式化代币数量字符串/数字为常规的可读格式
 * Format Token Amount String/Number into Regular Readable Format
 *
 * 与 formatCompactNumber 不同，这里采用完整的十进制表示（不使用 K/M 简写），
 * 仅做小数位数控制 + 千分位分组，适合展示精确的代币余额。
 * Unlike formatCompactNumber, this uses full decimal representation (no K/M shorthand),
 * only performs fractional digit control + thousand separators, suitable for
 * displaying precise token balances.
 *
 * 特殊处理：
 * Special handling:
 *  - 传入非数字字符串（例如 NaN、空字符串）→ 兜底返回 "0"
 *    Passing non-numeric strings (e.g. NaN, empty string) → fallback to "0"
 *  - 不强制保留 trailing zeros（minimumFractionDigits = 0）
 *    Does not enforce trailing zeros (minimumFractionDigits = 0)
 *
 * @param value               代币数量（string 或 number，支持 formatUnits 返回的字符串）
 *                            Token amount (string or number; accepts strings from formatUnits)
 * @param maximumFractionDigits 最多保留多少位小数（默认 4）
 *                            Maximum fractional digits to keep (default 4)
 * @returns 经过千分位 + 小数位控制的可读数字字符串
 *          Readable number string with thousand separators + fractional control
 */
export function formatTokenAmount(value: string | number, maximumFractionDigits = 4) {
  const numericValue = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(numericValue)) {
    return "0";
  }

  return new Intl.NumberFormat("en", {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  }).format(numericValue);
}
