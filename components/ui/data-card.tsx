/**
 * DataCard — 数据卡片组件
 * DataCard — data card component
 *
 * 通用数据展示卡片，用于以"标签-数值-辅助说明"的形式呈现单个数据点。
 * A generic data display card for presenting a single data point in "label-value-helper" format.
 *
 * 主要用途：
 * Primarily used for:
 *  1. 仪表盘页面展示关键指标（如钱包地址、合约地址等较长文本数据）
 *     Dashboard page displaying key metrics (e.g. wallet address, contract address and other long text data)
 *  2. 详情页面展示元数据信息
 *     Detail page displaying metadata information
 *  3. 支持深色/浅色主题自适应
 *     Supports dark/light theme adaptation
 */

type DataCardProps = {
  label: string;
  value: string;
  helper?: string;
};

/**
 * DataCard 渲染函数 — 数据卡片组件渲染
 * DataCard render function — data card component rendering
 *
 * 以卡片形式展示数据，包含三个部分：
 * Displays data in card format with three sections:
 *  - label: 顶部小号大写标签文本，用于标识数据类型
 *    Top small uppercase label text, used to identify the data type
 *  - value: 主要数据值，字号较大，支持长文本自动换行
 *    Main data value, larger font size, supports automatic line wrapping for long text
 *  - helper: (可选) 底部辅助说明文本，提供额外上下文信息
 *    (optional) Bottom helper text providing additional context information
 *
 * @param {DataCardProps} props - 组件属性对象 / Component props object
 * @param {string} props.label - 数据标签（顶部显示）/ Data label (displayed at top)
 * @param {string} props.value - 数据值（主体显示）/ Data value (displayed as main content)
 * @param {string} [props.helper] - 辅助说明文本（可选，底部显示）/ Helper text (optional, displayed at bottom)
 */
export function DataCard({ label, value, helper }: DataCardProps) {
  return (
    <article className="rounded-lg border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
      <p className="text-xs font-semibold uppercase text-foreground/50">
        {label}
      </p>
      <p className="mt-3 break-words text-lg font-semibold">{value}</p>
      {helper ? (
        <p className="mt-2 text-sm text-foreground/55">{helper}</p>
      ) : null}
    </article>
  );
}
