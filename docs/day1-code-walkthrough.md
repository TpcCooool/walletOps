# Day 1：授权扫描主线复习稿

> 核验基准：`feature/abi-contract-panel` / `23b6220`（2026-09-16）。本文区分已经提交的 L1/L2 与仍待建设的 L3/L4；本地提交不冒充已经部署上线。

## 一句话定位

WalletOps Console 是一个非托管的 EVM 钱包授权风险看板：默认用 L1 快速检查当前持仓 Token 对 known spender 的 allowance；用户也可以显式执行有边界的 L2 Approval 日志发现，再用当前 allowance 确认风险，并由所有者钱包发起 `approve(spender, 0)` 撤销。

## 当前真实数据流

```mermaid
flowchart LR
    A[watchlist 地址 + 扫描链] --> B[GET /api/wallets/:address/approvals]
    B --> C[校验 EVM 地址和 chainId]
    C --> D[Alchemy alchemy_getTokenBalances]
    D --> E[过滤余额为 0 的 Token<br/>最多取 APPROVALS_MAX_TOKENS]
    E --> F[并发读取 Token metadata]
    F --> G{mode}
    G -->|known| H[Token x known spender]
    G -->|history| I[固定 safe head + 有界 lookback<br/>自适应分片发现 Spender]
    I --> J[合并 known + retained candidates]
    H --> K[viem multicall allowance<br/>allowFailure: true]
    J --> K
    K --> L[丢弃失败项和 allowance 为 0 的项]
    L --> M[风险排序 + coverage]
    M --> N[前端汇总与表格]
    N --> O[连接钱包点击 Revoke]
    O --> P[approve spender, 0]
    P --> Q[等待交易回执]
```

## 三个核心文件怎么讲

### 1. `app/api/wallets/[address]/approvals/route.ts`

- 输入是 URL 中的钱包地址、`chainId` 和 `mode=known|history`；缺省是 `known`，无效 mode 在 provider 调用前返回 400。
- Token 来源不是全历史 Approval 日志，而是 Alchemy 返回的“当前非零 ERC20 持仓”。默认最多扫描 25 个 Token。
- known 模式使用按链维护的 Permit2、Uniswap、1inch、PancakeSwap 等 Spender，并允许用环境变量追加。
- history 模式必须先通过本地管理员或 Supabase 用户鉴权；本地开发使用进程内限流，Supabase 用户调用 Postgres 原子 RPC 做跨实例限流，RPC 异常会在 Alchemy 请求前失败关闭。
- history 只处理配置上限内的当前持仓 Token：固定安全 head 和精确 lookback，自适应扩大/缩小日志窗口，做有界 retry/backoff，并在扫描器内部限制保留的唯一 Spender 数量。
- 两种模式最终都用 viem `multicall` 读取当前 allowance；history 会按配置拆分 allowance batch。
- `allowFailure: true` 把单个非标准或垃圾 Token 的 revert 隔离掉，不让一次失败拖垮整个扫描。
- allowance 为 0 的结果不展示；其余结果做额度分级和排序。history 还返回 JSON-safe 的请求范围、完成高度、Token cap、Spender 截断和 `complete / partial` coverage。

### 2. `lib/approval-history-scanner.ts` 与 `lib/approval-history-access.ts`

- scanner 只在一个请求内完成有界扫描，不保存跨请求 checkpoint；连续成功才扩大窗口，失败缩小后重试同一 cursor，最小窗口仍失败就保留已完成范围并返回 partial。
- scanner 即使达到 Spender 保留上限也会继续推进区块覆盖，只停止保留新的唯一地址，并标记 `spendersTruncated`，避免高基数日志先把内存撑大。
- access 将昂贵 history 路径与默认 known 路径分开；生产 Supabase 用户依赖 migration 中的原子固定窗口 RPC，本地管理员的 Map 只服务单进程开发。

### 3. `lib/token-risk.ts`

这不是授权额度评分，而是 Token 元数据可信度的另一条辅助规则：

- `chainId + contract address` 命中配置黑名单或内置黑名单，直接标为 spam。
- 命中已验证主流 Token 地址，直接标为 safe。
- 其余 Token 再按空投/领取等关键词、夸张标点、异常 symbol、超长名称、冒用主流品牌等特征累计分数。
- 0 分是 safe，1 分是 warning，2 分及以上是 spam。

它目前用于 Token 列表相关能力，不参与 `approvals/route.ts` 的 unlimited / high / normal 判断。面试时不要把两套风险规则混成一套。

### 4. `app/(dashboard)/dashboard/approvals/page.tsx`

- 页面从 Zustand watchlist 取出全部观察地址；链或 watchlist 变化时自动跑 known，history 只能在单个钱包卡片点击 `Historical discovery` 触发，一次点击只产生一个受限请求。
- 多钱包 known 扫描使用 `Promise.all`；`AbortController + generation` 会取消客户端等待并阻止过期响应覆盖新状态，但不宣称已经停止服务端开始执行的 RPC。
- 前端汇总 total / unlimited / high / normal，再按钱包渲染授权表格。
- history 响应会显示 complete/partial、请求范围、完成高度、扫描/被 cap 的 Token 数、候选数和截断原因；partial 不会丢弃已经确认的 allowance 结果。
- Revoke 在按钮和提交函数两层校验“扫描 owner = 连接地址”以及“扫描链 = 连接链”，通过后才调用 `approve(spender, 0)`，再用 `useWaitForTransactionReceipt` 等待 hash 的回执。
- 当前 UI 只把签名提交阶段和等待回执阶段显示为 `Revoking...`；等待结束后显示 `Submitted`，尚未区分 receipt 成功与失败，也不会自动重扫。

## 三个高频“为什么”

### 为什么扫描 API 放服务端？

服务端 Route Handler 可以保管 `ALCHEMY_API_KEY`、统一做输入校验、数据聚合和错误结构，浏览器只面对业务 JSON。注意：`NEXT_PUBLIC_*_RPC_URL` 本来就是公开给浏览器的，如果 URL 内嵌 provider key，就不能把它当秘密；应给浏览器使用公开或受限额的 RPC，把扫描用的 key 留在服务端。

### 为什么用 multicall，不用 `Promise.all(readContract)`？

假设 25 个 Token、4 个 spender，就有 100 次 allowance 读取。逐个并发会产生大量 RPC 往返，容易触发 provider 429。Multicall 把读取聚合到一次链上只读调用；`allowFailure` 又能把单项 revert 隔离，因此同时改善请求数量和容错性。

### `0xffff...ffff` 是什么？

它是 256 位无符号整数的最大值，也就是 `2^256 - 1`。ERC20 DApp 常用它表达“不限额度”。当前代码只有 allowance 等于这个最大值时才标记 unlimited；格式化额度大于等于 100,000 标 high，其他非零值标 normal。

## 当前边界（要主动讲）

- L1 只查“当前非零持仓 Token × 已配置 known spender”的当前 allowance。
- L2 能发现当前持仓 Token 在披露区块范围内的历史 Spender，但 Token、lookback、并发、保留候选和 allowance batch 都有上限。
- L2 仍会漏掉余额已经为 0 的 Token、lookback 之前的事件和被 cap 的候选；partial 必须按 partial 解释。
- 它不是钱包级全历史 Approval 索引，也没有持久化 checkpoint、reorg 修复、独立 Worker 或多链任务队列。
- high 的 100,000 是 Token 数量阈值，不等于统一的美元风险，因为不同 Token 价格不同。
- watchlist 能观察任意地址，但 Revoke 只能改变当前连接钱包自己的授权。演示时观察地址、连接地址、目标链必须匹配，并需要用户签名和 gas。

## 60 秒口述版

这个项目核心是做 ERC20 授权风险发现、确认和撤销。默认扫描会拿当前非零持仓 Token 和按链配置的 known spender 组合，用 multicall 查询真实 allowance；它快且成本可控。为了覆盖小众协议，我又加了显式 history 模式：先固定安全区块，在有界 lookback 内用自适应窗口扫描 Approval 日志，发现 Spender 后仍重新查询当前 allowance。这个路径有鉴权、跨实例限流设计、Token/并发/候选/batch 上限，并把不完整扫描明确返回 partial。前端只有用户点击才启动 history，并展示实际覆盖范围。最终过滤零授权，把最大 uint256 标成 unlimited、十万以上标 high，再允许正确 owner 在正确链上签名 `approve(spender, 0)`。边界是 L2 仍从当前持仓出发，不是钱包级全历史索引。

## Git 演进证据

- `4ea09b0`：加入服务端 allowance 扫描和前端撤销主流程。
- `16c0e84`：加入 EVM 多链扫描与链选择器。
- `2c86f99`：把逐项读取改成 multicall，并处理异常 Token 的单项失败。

## 本次验收边界

- 自动化测试、ESLint、TypeScript 和 Next.js build 以本次最终命令输出为准，不沿用旧的 23 用例数字。
- history 的 provider 行为由离线 mock 覆盖；没有 Alchemy key 时不能宣称完成真实 RPC 压测。
- Supabase 限流 migration 已纳入代码，但当前机器没有 Supabase CLI/数据库连接，尚未在真实项目执行验证。
- 未执行真实 revoke；链上写操作必须由用户本人钱包明确批准。
