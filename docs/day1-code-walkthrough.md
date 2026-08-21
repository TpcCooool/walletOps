# Day 1：授权扫描主线复习稿

> 核验基准：`feature/abi-contract-panel`，HEAD `c2edec4`。本文只描述当前源码能证明的能力，并把面试计划中已经过时或容易混淆的说法单独标出。

## 一句话定位

WalletOps Console 是一个非托管的 EVM 钱包授权风险看板：它读取 watchlist 地址当前持有的 ERC20 Token，检查这些 Token 对已配置 known spender 的现有 allowance，按额度风险排序，并允许当前连接的钱包发起 `approve(spender, 0)` 撤销交易。

## 当前真实数据流

```mermaid
flowchart LR
    A[watchlist 地址 + 扫描链] --> B[GET /api/wallets/:address/approvals]
    B --> C[校验 EVM 地址和 chainId]
    C --> D[Alchemy alchemy_getTokenBalances]
    D --> E[过滤余额为 0 的 Token<br/>最多取 APPROVALS_MAX_TOKENS]
    E --> F[并发读取 Token metadata]
    F --> G[Token x known spender<br/>构造 allowance 调用]
    G --> H[viem multicall<br/>allowFailure: true]
    H --> I[丢弃失败项和 allowance 为 0 的项]
    I --> J[unlimited / high / normal<br/>按风险降序]
    J --> K[前端汇总与表格]
    K --> L[连接钱包点击 Revoke]
    L --> M[approve spender, 0]
    M --> N[等待交易回执]
```

## 三个核心文件怎么讲

### 1. `app/api/wallets/[address]/approvals/route.ts`

- 输入是 URL 中的钱包地址和 query 中的 `chainId`；先做地址、支持链校验。
- Token 来源不是全历史 Approval 日志，而是 Alchemy 返回的“当前非零 ERC20 持仓”。默认最多扫描 25 个 Token。
- spender 不是任意 spender，而是代码中按链维护的 Permit2、Uniswap、1inch、PancakeSwap 等 known spender，并允许用环境变量追加。
- 对 Token 与 spender 做笛卡尔积，然后用一次 viem `multicall` 批量读取 `allowance(owner, spender)`。
- `allowFailure: true` 把单个非标准或垃圾 Token 的 revert 隔离掉，不让一次失败拖垮整个扫描。
- allowance 为 0 的结果不展示；其余结果做额度分级和排序，再连同 `coverageNotice` 返回。

### 2. `lib/token-risk.ts`

这不是授权额度评分，而是 Token 元数据可信度的另一条辅助规则：

- `chainId + contract address` 命中配置黑名单或内置黑名单，直接标为 spam。
- 命中已验证主流 Token 地址，直接标为 safe。
- 其余 Token 再按空投/领取等关键词、夸张标点、异常 symbol、超长名称、冒用主流品牌等特征累计分数。
- 0 分是 safe，1 分是 warning，2 分及以上是 spam。

它目前用于 Token 列表相关能力，不参与 `approvals/route.ts` 的 unlimited / high / normal 判断。面试时不要把两套风险规则混成一套。

### 3. `app/(dashboard)/dashboard/approvals/page.tsx`

- 页面从 Zustand watchlist 取出全部观察地址；链或 watchlist 变化时重新请求。
- 多钱包扫描使用 `Promise.all`；切链前清空旧结果，并用 `AbortController` 避免卸载后继续写状态。
- 前端汇总 total / unlimited / high / normal，再按钱包渲染授权表格。
- Revoke 调用连接钱包的 `approve(spender, 0)`，然后用 `useWaitForTransactionReceipt` 等待 hash 的回执。
- 当前 UI 只把签名提交阶段和等待回执阶段显示为 `Revoking...`；等待结束后显示 `Submitted`，尚未区分 receipt 成功与失败，也不会自动重扫。

## 三个高频“为什么”

### 为什么扫描 API 放服务端？

服务端 Route Handler 可以保管 `ALCHEMY_API_KEY`、统一做输入校验、数据聚合和错误结构，浏览器只面对业务 JSON。注意：`NEXT_PUBLIC_*_RPC_URL` 本来就是公开给浏览器的，如果 URL 内嵌 provider key，就不能把它当秘密；应给浏览器使用公开或受限额的 RPC，把扫描用的 key 留在服务端。

### 为什么用 multicall，不用 `Promise.all(readContract)`？

假设 25 个 Token、4 个 spender，就有 100 次 allowance 读取。逐个并发会产生大量 RPC 往返，容易触发 provider 429。Multicall 把读取聚合到一次链上只读调用；`allowFailure` 又能把单项 revert 隔离，因此同时改善请求数量和容错性。

### `0xffff...ffff` 是什么？

它是 256 位无符号整数的最大值，也就是 `2^256 - 1`。ERC20 DApp 常用它表达“不限额度”。当前代码只有 allowance 等于这个最大值时才标记 unlimited；格式化额度大于等于 100,000 标 high，其他非零值标 normal。

## MVP 边界（要主动讲）

- 只查“当前非零持仓 Token × 已配置 known spender”的当前 allowance。
- 会漏掉未知 spender、当前余额已经为 0 的 Token，以及不在前 25 个以内的 Token。
- 它不是全历史 Approval 事件索引，也不是成熟的安全审计或恶意合约判定系统。
- high 的 100,000 是 Token 数量阈值，不等于统一的美元风险，因为不同 Token 价格不同。
- watchlist 能观察任意地址，但 Revoke 只能改变当前连接钱包自己的授权。演示时观察地址、连接地址、目标链必须匹配，并需要用户签名和 gas。

## 60 秒口述版

这个项目核心是做 ERC20 授权风险扫描和撤销。用户先把地址放进 watchlist，再选择要看的链。前端请求 Next.js 的 approvals API，服务端用 Alchemy 拉这个地址当前非零的 ERC20 持仓，然后把这些 Token 和按链配置的 known spender 做组合，读取每一组的 allowance。这里我没有用很多个并发 readContract，而是用 viem multicall 聚合读取，并打开 allowFailure，这样既减少 RPC 往返、降低 429 风险，也不会因为一个垃圾 Token 的 allowance 调用 revert 就让整次扫描失败。拿到结果后会过滤零授权，把 uint256 最大值标成 unlimited，十万以上标 high，其余非零标 normal，再按风险排序返回。用户连接自己的钱包后，可以发起 approve spender 为 0 的交易来撤销授权。它的边界是只查当前持仓和 known spender，不是全历史授权索引。

## Git 演进证据

- `4ea09b0`：加入服务端 allowance 扫描和前端撤销主流程。
- `16c0e84`：加入 EVM 多链扫描与链选择器。
- `2c86f99`：把逐项读取改成 multicall，并处理异常 Token 的单项失败。

## 本次本地验收

- Next.js 16.2.4 开发服务器可在 `http://localhost:3000` 启动。
- 本地登录、添加 Vitalik demo watchlist、Ethereum 授权扫描成功。
- 扫描到前 25 个 Token、4 个 known spender，并返回 4 条 unlimited 结果。
- Vitest：5 个测试文件、23 个用例全部通过。
- 未执行真实 revoke：测试地址不是本机可签名账户，链上写操作必须由用户本人钱包批准。

