# WalletOps Console

> 一个非托管的 EVM 钱包操作看板：默认快速检查已知协议 Spender，也可显式执行有边界的 Approval 历史发现，最终以当前链上 allowance 确认风险，并让钱包所有者发起撤销。

## 为什么做这个项目

用户使用 DEX 或其他 DeFi 协议时，通常会先调用 ERC20 `approve`，允许协议合约代扣 Token。很多应用为了减少重复签名，会申请接近 `uint256` 最大值的额度。如果 spender 合约或其权限被攻破，尚未撤销的授权就可能成为资产风险。

WalletOps Console 把这条风险链路做成一个可演示的闭环：观察地址 → 读取当前 allowance → 风险分级 → 连接钱包 → `approve(spender, 0)` 撤销。

## 核心能力

- **多钱包观察**：维护 EVM 地址 watchlist，并同时扫描多个观察地址。
- **六条主网扫描**：Ethereum、Arbitrum、Optimism、BNB Smart Chain、Base、Polygon。
- **两级授权检查**：页面自动执行 L1“当前非零 ERC20 持仓 × known spender”；用户可在单个钱包卡片点击 `Historical discovery` 执行 L2，在明确区块范围内发现历史 Spender 候选。
- **自适应日志扫描**：L2 固定安全 head，连续成功时扩大区块窗口，provider 失败时缩小窗口并进行有界退避；失败会返回 `partial`，不会伪装成完整覆盖。
- **当前状态确认**：历史事件只用于发现候选，页面展示前仍批量读取 `allowance(owner, spender)`，并过滤失败项与零授权。
- **批量容错读取**：使用 viem `multicall({ allowFailure: true })`，减少 RPC 往返，并隔离单个非标准 Token 的 revert。
- **授权额度分级**：`uint256` 最大值标记为 `unlimited`，格式化额度 ≥ 100,000 标记为 `high`，其他非零额度标记为 `normal`。
- **钱包签名撤销**：通过 wagmi 调用 Token 的 `approve(spender, 0)`，并等待交易回执。
- **Token 元数据提示**：在 Token 页面用地址白/黑名单、钓鱼关键词和异常符号规则标记 `safe / warning / spam`。

## 架构与数据流

```mermaid
flowchart LR
    subgraph Browser["浏览器"]
        A["watchlist 地址 + 扫描链"]
        B["Approvals 页面"]
        C["RainbowKit + wagmi"]
    end

    subgraph Next["Next.js 16 App Router"]
        D["GET /api/wallets/:address/approvals"]
        E["地址与 chainId 校验"]
        F["known / bounded history 候选集"]
        G["额度分级 + 排序"]
    end

    subgraph Chain["Alchemy RPC + EVM"]
        H["alchemy_getTokenBalances"]
        I["alchemy_getTokenMetadata"]
        J["Approval logs + Multicall3 allowance"]
        K["ERC20: approve spender, 0"]
    end

    A --> B --> D --> E --> H --> I --> F --> J --> G --> B
    B -->|用户点击 Revoke| C
    C -->|钱包确认并支付 gas| K
    K -->|交易回执| C
```

### 授权扫描主线

1. 前端从 Zustand watchlist 取得观察地址。链或 watchlist 变化时自动请求 `mode=known`；只有用户在某个钱包卡片点击 `Historical discovery` 才为该钱包请求一次 `mode=history`，避免一次 UI 操作按 watchlist 数量重复消耗用户限额。
2. 服务端校验地址与支持链，用 Alchemy 取得当前非零 ERC20 余额及 Token metadata；默认最多处理 25 个 Token。
3. `known` 模式把 Token 与按链维护的 Permit2、Uniswap、1inch、PancakeSwap 等 known spender 组合，也支持环境变量扩展。
4. `history` 模式先鉴权和限流，再对受 Token 数量与并发上限保护的当前持仓 Token 执行自适应 `eth_getLogs`；发现地址在扫描器内部即做去重和保留上限控制。
5. 两种模式都通过 Multicall3 读取当前 `allowance(owner, spender)`。`allowFailure: true` 隔离单项 revert；history 模式还会把 allowance 调用分批，避免高基数候选造成单次无界请求。
6. 服务端丢弃失败项与零授权，做 `unlimited / high / normal` 分级。history 响应额外返回请求区块范围、完成高度、Token cap、候选截断和 `complete / partial` 状态。
7. 当前连接钱包可以调用对应 Token 的 `approve(spender, 0)`；私钥和签名始终留在钱包中。

## 技术栈与选型

| 层 | 技术 | 项目中的作用 |
|---|---|---|
| Web 框架 | Next.js 16 App Router、React 19、TypeScript | Route Handler 承担服务端链上数据聚合，客户端页面承担钱包交互 |
| 钱包接入 | RainbowKit、wagmi 2 | 钱包连接、链状态、写交易和回执等待 |
| EVM 客户端 | viem 2 | 类型安全的 ABI 调用、地址处理、Multicall3 读取 |
| 链上数据 | Alchemy JSON-RPC / Token API | Token 余额、metadata、资产活动和 allowance RPC |
| 状态 | Zustand、TanStack Query | watchlist 客户端状态与 wagmi 查询基础设施 |
| 认证与存储 | Supabase SSR / Postgres | 生产登录、邮箱 allowlist、watchlist 持久化，以及生产 history 请求的跨实例原子限流 |
| 样式 | Tailwind CSS 4、Lucide React | Dashboard UI 与图标 |
| 测试 | Vitest 4 | Token 风险纯函数和 API Route Handler 单元测试 |

## 两套风险不要混淆

项目中存在两套目标不同的规则：

| 规则 | 所在位置 | 输出 | 判断对象 |
|---|---|---|---|
| 授权额度风险 | `app/api/wallets/[address]/approvals/route.ts` | `unlimited / high / normal` | 当前 allowance 的额度 |
| Token 元数据风险 | `lib/token-risk.ts` | `safe / warning / spam` | Token 地址、名称和 symbol 是否可疑 |

Token 元数据规则会先检查 `chainId + contract address` 白名单与黑名单，再检查空投/领取等关键词、异常标点、纯数字 symbol、超长名称和主流品牌冒用。它目前用于 Token 页面，不参与授权额度分级。

## 关键难点与取舍

### 1. 为什么用 multicall，而不是并发多个 readContract？

默认扫描 25 个 Token。以 Ethereum 的 4 个内置 spender 为例，一次扫描最多会构造 100 个 allowance 读取。直接 `Promise.all(readContract)` 会产生大量 RPC 往返，容易触发 provider 429。Multicall3 将它们聚合到一次 `eth_call`；`allowFailure` 还能让垃圾或非标准 Token 的单项失败不拖垮整个钱包扫描。

### 2. 为什么 Alchemy key 放服务端？

非 `NEXT_PUBLIC_` 环境变量不会进入浏览器 bundle。扫描所需的 `ALCHEMY_API_KEY` 由 Route Handler 读取，浏览器只接收聚合后的业务 JSON。`NEXT_PUBLIC_*_RPC_URL` 是钱包侧公开配置，不应把包含秘密 key 的 URL 放进去。

### 3. 为什么主动限制扫描范围？

当前方案包含快速 L1 和有边界的 L2，但仍不是钱包级全历史授权索引：

- 只检查当前余额非零的 Token；
- L1 只检查配置过的 known spender；L2 能发现区块范围内的未知 Spender 候选；
- Token、history Token、日志窗口、保留 Spender、并发和 allowance batch 都有独立上限；
- L2 只扫描响应中披露的近期区块范围，不从创世块建立完整索引；
- `high` 使用 Token 数量阈值，不等同于美元价值风险；
- Token 元数据规则是启发式提示，不是恶意合约审计结论。

L3/L4 仍需要持久化事件、checkpoint、链重组回扫、独立 Worker、任务队列和多链 job 状态；这些不能用 Next.js Route Handler 的内存状态冒充。

## Revoke 演示前提

watchlist 可以观察任意地址，但链上撤销只能由 Token owner 自己签名。演示 Revoke 时必须同时满足：

- watchlist 地址与当前连接钱包地址一致；
- 钱包连接到目标授权所在的链；
- 该钱包确实存在扫描范围内的非零授权；
- 钱包有足够原生币支付 gas。

页面会在按钮层和提交函数中同时校验扫描 owner 与连接地址、扫描链与连接链；不匹配时 Revoke 保持禁用。

当前页面会展示交易提交和等待回执状态，但还没有细分最终成功/失败提示，也不会在成功后自动重扫。

## 其他已实现能力

- Token Portfolio：Alchemy Token API 拉取 ERC20 持仓，并提供 Token 元数据风险提示与 spam 隐藏。
- Transaction Activity：优先使用 Alchemy `alchemy_getAssetTransfers` 拉取收发活动，失败时回退 Etherscan。
- Quick Transfer：连接钱包后发送当前链原生币。
- Watchlist：生产环境使用 Supabase 持久化；本地 `admin / admin` 开发会话使用进程内临时 watchlist，重启服务后会清空。
- API 基础设施：统一错误负载、request ID 与 CORS 限制。

## 本地运行

要求 Node.js 20.9 或更高版本。

```bash
npm install
cp .env.example .env.local
```

至少配置服务端 Alchemy key：

```bash
ALCHEMY_API_KEY=your_alchemy_key
```

如需生产式登录和持久化 watchlist，再配置：

```bash
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

生产环境启用 `mode=history` 前，还必须把
`supabase/migrations/20260825194046_approval_history_rate_limit.sql` 应用到同一个 Supabase 项目。Supabase 登录用户通过数据库原子 RPC 共享每分钟两次的限额；本地 `admin / admin` 仅使用进程内限流，不能代表多实例生产保护。

启动开发服务器：

```bash
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)。开发环境也可以使用 `admin / admin` 本地登录；该模式只用于本地演示。

所有可选 RPC、provider、CORS、spender 与 Token 黑名单配置见 [`.env.example`](./.env.example)。

## 测试和构建

```bash
npm run test:run
npm run lint
npm run build
```

`token-risk` 单元测试覆盖：

- 以太坊和 BNB Chain 已验证 Token 合约白名单；
- 内置与环境变量 Token 黑名单；
- 英文及中文钓鱼/空投关键词；
- 可疑标点、纯数字 symbol、超长名称；
- 未验证合约冒用主流品牌；
- 普通 Token 的 safe 分支。

## 目录索引

```text
app/
  (dashboard)/dashboard/
    approvals/                         # known/history 扫描、coverage 与 revoke
    wallets/                           # watchlist 管理
    tokens/                            # ERC20 持仓与 Token 风险提示
    transactions/                      # 资产活动
  api/
    wallets/[address]/approvals/       # known/history 候选发现 + current allowance
    wallets/[address]/tokens/          # Alchemy Token API + Token 风险
    wallets/[address]/transactions/    # Alchemy，失败时回退 Etherscan
    watchlist/                         # Supabase / 本地开发 watchlist

lib/
  alchemy-token-api.ts                 # Alchemy RPC 与 viem public client
  approval-helpers.ts                  # known spender、风险和错误契约
  approval-history-scanner.ts          # 自适应区块窗口、退避、partial coverage
  approval-history-access.ts           # history 鉴权与本地/Supabase 限流
  approval-ui.ts                       # 单钱包 history 选择与 revoke owner/chain 守卫
  token-risk.ts                        # Token 元数据风险纯函数
  chains.ts                            # 支持链与浏览器链接
  api/                                 # API 客户端、错误响应与 CORS
  supabase/                            # SSR 客户端和环境配置
  store/                               # Zustand watchlist store

tests/
  api/                                 # Route Handler 测试
  lib/                                 # 扫描器、访问控制、UI 安全守卫等纯函数测试

supabase/migrations/                   # 生产 history 跨实例限流 SQL
```

## 当前边界

- 仅支持 EVM；Solana 的 SPL delegate、钱包和 SDK 模型不在本项目范围内。
- 当前数据获取是页面加载、切链、watchlist 变化或用户点击历史发现时按需请求，不是 WebSocket 实时监听。
- L2 有 provider 退避，但没有持久化 checkpoint、跨请求断点恢复、链重组修复、独立 Worker、Telegram Bot、NAS worker、webhook 推送或完整缓存；这些属于 L3/L4 设计方向。
