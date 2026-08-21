/**
 * 邮箱白名单验证模块 — 邮箱与域名访问权限校验
 * Email Whitelist Validation Module — Email and domain access permission check
 *
 * 该模块提供了基于邮箱地址白名单（精确邮箱 + 域名后缀匹配）的访问控制工具，
 * 用于限制登录或注册时允许进入系统的用户范围。支持从逗号分隔的配置字符串解析列表。
 * This module provides access control utilities based on email whitelisting
 * (exact email + domain suffix matching), used to restrict which users are allowed
 * into the system during login or registration. Supports parsing lists from
 * comma-separated configuration strings.
 *
 * 主要功能：
 * Main features:
 *  1. parseCsv: 将逗号分隔的字符串解析为干净的字符串数组（CSV 简易版）
 *     parseCsv: Parse comma-separated strings into clean string arrays (simplified CSV)
 *  2. normalizeEmail: 邮箱标准化（去空格 + 转小写），确保比较一致
 *     normalizeEmail: Email normalization (trim + lowercase) for consistent comparison
 *  3. isEmailAllowedByConfig: 根据邮箱列表和域名列表判断邮箱是否被允许
 *     isEmailAllowedByConfig: Check whether an email is allowed based on email list and domain list
 */

/**
 * 解析逗号分隔的 CSV 格式字符串 — 轻量级配置解析
 * Parse Comma-separated CSV String — Lightweight config parser
 *
 * 支持 undefined 输入（视为空字符串）、自动去除每项两侧空白、过滤空项。
 * Supports undefined input (treated as empty string), automatically trims
 * whitespace on both sides of each item, and filters out empty items.
 *
 * @param value 待解析的 CSV 字符串，未传入时视为空
 *              CSV string to parse, treated as empty if not provided
 * @returns 经过 trim 和去空项的字符串数组（从不返回 null）
 *          Array of strings after trim and empty removal (never returns null)
 */
export function parseCsv(value: string | undefined) {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * 邮箱标准化 — 统一格式以便比较
 * Normalize Email — Unify format for comparison
 *
 * 先去除首尾空白字符，再转为全小写。
 * 这是所有邮箱匹配场景的前置步骤，避免因大小写或前后空格导致的不匹配。
 * First removes leading/trailing whitespace, then converts to full lowercase.
 * This is the prerequisite step for all email matching scenarios, avoiding
 * mismatches caused by case or leading/trailing spaces.
 *
 * @param value 原始邮箱地址字符串
 *              Raw email address string
 * @returns 标准化后的邮箱字符串（trimmed + lowercase）
 *          Normalized email string (trimmed + lowercase)
 */
export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

/**
 * 判断邮箱是否被白名单配置允许 — 精确邮箱 + 域名后缀匹配
 * Check if Email is Allowed by Whitelist Config — Exact email + domain suffix matching
 *
 * 判断规则（按优先级）：
 * Decision rules (by priority):
 *  1. 如果 allowedEmails 和 allowedDomains 都为空数组 → 视为关闭白名单，直接允许全部
 *     If both allowedEmails and allowedDomains are empty arrays → whitelist disabled, allow all
 *  2. 邮箱（标准化后）精确匹配 allowedEmails 中任一项 → 允许
 *     Email (after normalization) exactly matches any item in allowedEmails → allow
 *  3. 邮箱后缀（@ 后面的部分）匹配 allowedDomains 中任一项 → 允许
 *     Email suffix (part after @) matches any item in allowedDomains → allow
 *  4. 以上均不满足 → 拒绝
 *     None of the above → deny
 *
 * 输入参数中的邮箱和列表会在函数内部自动完成标准化，调用方无需提前处理。
 * The email and lists in the input parameters are automatically normalized inside
 * the function; the caller does not need to pre-process them.
 *
 * @param email          待校验的邮箱地址
 *                       Email address to validate
 * @param allowedEmails  允许的精确邮箱列表（readonly，不修改入参）
 *                       Allowed exact email list (readonly, does not modify input)
 * @param allowedDomains 允许的邮箱域名后缀列表（readonly，不修改入参）
 *                       Allowed email domain suffix list (readonly, does not modify input)
 * @returns 是否允许该邮箱访问（true = 允许）
 *          Whether the email is allowed access (true = allowed)
 */
export function isEmailAllowedByConfig({
  email,
  allowedEmails,
  allowedDomains,
}: {
  email: string;
  allowedEmails: readonly string[];
  allowedDomains: readonly string[];
}) {
  const normalized = normalizeEmail(email);
  const normalizedEmails = allowedEmails.map(normalizeEmail);
  const normalizedDomains = allowedDomains.map(normalizeEmail);

  if (normalizedEmails.length === 0 && normalizedDomains.length === 0) {
    return true;
  }

  if (normalizedEmails.includes(normalized)) {
    return true;
  }

  const atIndex = normalized.lastIndexOf("@");
  if (atIndex === -1) {
    return false;
  }

  return normalizedDomains.includes(normalized.slice(atIndex + 1));
}
