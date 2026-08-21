/**
 * StatCard — 统计卡片组件
 * StatCard — statistics card component
 *
 * 用于展示数值型统计指标的卡片组件，以"标签-数值-辅助说明"三行结构呈现关键数据。
 * Card component for displaying numerical statistical indicators, presenting
 * key data in a "label-value-helper" three-row structure.
 *
 * 主要用途：
 * Primarily used for:
 *  1. 仪表盘概览页面展示统计指标（如钱包总数、交易次数、Gas 平均价格等）
 *     Dashboard overview page displaying statistical indicators
 *     (e.g. total wallets, transaction count, average gas price, etc.)
 *  2. 数据汇总区域展示聚合数值
 *     Data summary area displaying aggregated values
 *  3. 与 DataCard 的区别：StatCard 强调大字号数值展示，DataCard 偏向标签/长文本
 *     Difference from DataCard: StatCard emphasizes large-font value display,
 *     while DataCard leans toward labels/long text
 */

type StatCardProps = {
  label: string;
  value: string;
  helper: string;
};

/**
 * StatCard 渲染函数 — 统计卡片组件渲染
 * StatCard render function — statistics card component rendering
 *
 * 以卡片形式展示统计数据，包含三个部分：
 * Displays statistical data in card format with three sections:
 *  - label: 第一行普通字重小号文本，说明统计指标的含义
 *    First row normal weight small text, explaining the meaning of the statistic
 *  - value: 第二行大号加粗文本，展示统计数值（核心视觉焦点）
 *    Second row large bold text, displaying the statistical value (core visual focus)
 *  - helper: 第三行小号辅助文本，提供数值的上下文说明或时间范围
 *    Third row small helper text, providing contextual explanation or time range for the value
 *
 * @param {StatCardProps} props - 组件属性对象 / Component props object
 * @param {string} props.label - 统计指标标签文本 / Statistical indicator label text
 * @param {string} props.value - 统计数值（通常为数字字符串）/ Statistical value (usually numeric string)
 * @param {string} props.helper - 辅助说明文本（如时间范围、单位说明等）/ Helper text (e.g. time range, unit description)
 */
export function StatCard({ label, value, helper }: StatCardProps) {
  return (
    <article className="rounded-lg border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
      <p className="text-sm text-foreground/60">{label}</p>
      <p className="mt-3 text-2xl font-semibold">{value}</p>
      <p className="mt-2 text-sm text-foreground/55">{helper}</p>
    </article>
  );
}
