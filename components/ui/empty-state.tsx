/**
 * EmptyState — 空状态占位组件
 * EmptyState — empty state placeholder component
 *
 * 用于页面内容为空或尚未实现时的占位展示，提供视觉提示和上下文说明。
 * Used as a placeholder when page content is empty or not yet implemented,
 * providing visual cues and contextual descriptions.
 *
 * 主要用途：
 * Primarily used for:
 *  1. 路由脚手架阶段的占位（功能尚未开发时显示）
 *     Placeholder during route scaffolding (displayed when features are not yet developed)
 *  2. 数据查询结果为空时的友好提示
 *     Friendly prompt when data query results are empty
 *  3. 保持页面布局结构一致性，避免白屏
 *     Maintains page layout structure consistency, avoids blank screen
 */

type EmptyStateProps = {
  title: string;
};

/**
 * EmptyState 渲染函数 — 空状态组件渲染
 * EmptyState render function — empty state component rendering
 *
 * 以虚线边框卡片形式展示空状态，结构为：
 * Displays empty state in a dashed-border card with structure:
 *  - 标题(title): 空状态的主标题，说明当前状态
 *    Title: main title of empty state, explaining the current status
 *  - 描述文本: 固定说明文本，告知开发者此路由已预留结构，可直接添加数据获取、筛选和表格功能
 *    Description text: fixed explanatory text informing developers that
 *    this route has a reserved structure and data fetching, filters, and
 *    tables can be added directly without changing project structure
 *
 * @param {EmptyStateProps} props - 组件属性对象 / Component props object
 * @param {string} props.title - 空状态标题文本 / Empty state title text
 */
export function EmptyState({ title }: EmptyStateProps) {
  return (
    <section className="rounded-lg border border-dashed border-black/20 bg-white px-5 py-12 text-center shadow-sm dark:border-white/20 dark:bg-white/[0.03]">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-2xl text-sm text-foreground/60">
        This route is intentionally scaffolded so data fetching, filters, and
        tables can be added without changing the project structure.
      </p>
    </section>
  );
}
