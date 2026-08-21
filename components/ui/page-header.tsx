/**
 * PageHeader — 页面头部标题组件
 * PageHeader — page header title component
 *
 * 页面级头部组件，统一用于各功能页面顶部展示页面层级、标题和功能描述。
 * Page-level header component, uniformly used at the top of each feature page
 * to display page hierarchy, title, and feature description.
 *
 * 主要用途：
 * Primarily used for:
 *  1. 仪表盘各子页面的顶部导航引导（如：审批监控、钱包管理、代币组合等）
 *     Top navigation guide for dashboard sub-pages (e.g. Approval Monitor, Wallet Management, Token Portfolio)
 *  2. 提供视觉层级区分：小字号眉标 → 大标题 → 说明文本
 *     Provides visual hierarchy distinction: small eyebrow → large title → description text
 *  3. 蓝色眉标突出主题色，强化品牌识别
 *     Blue eyebrow highlights theme color, strengthens brand recognition
 */

type PageHeaderProps = {
  eyebrow: string;
  title: string;
  description: string;
};

/**
 * PageHeader 渲染函数 — 页面头部组件渲染
 * PageHeader render function — page header component rendering
 *
 * 渲染三段式页面头部结构：
 * Renders a three-section page header structure:
 *  - eyebrow: 顶部小号大写蓝色文本，用于标识页面所属功能分类/面包屑
 *    Top small uppercase blue text, used to identify the page's functional category/breadcrumb
 *  - title: 页面主标题，响应式字号（移动端 2xl / 桌面端 3xl）
 *    Page main title, responsive font size (2xl on mobile / 3xl on desktop)
 *  - description: 页面功能说明文本，限制最大宽度保证可读性
 *    Page feature description text, limited max-width for readability
 *
 * @param {PageHeaderProps} props - 组件属性对象 / Component props object
 * @param {string} props.eyebrow - 页面眉标文本（蓝色小字号大写）/ Page eyebrow text (blue small uppercase)
 * @param {string} props.title - 页面主标题 / Page main title
 * @param {string} props.description - 页面功能说明描述 / Page feature description
 */
export function PageHeader({ eyebrow, title, description }: PageHeaderProps) {
  return (
    <header>
      <p className="text-xs font-semibold uppercase text-[#1d4ed8]">
        {eyebrow}
      </p>
      <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">{title}</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-foreground/65">
        {description}
      </p>
    </header>
  );
}
