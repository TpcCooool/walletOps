# WalletOps Console

> 一个非托管的 EVM 钱包操作看板：按需扫描钱包对已知协议合约的 ERC20 授权额度，识别无限或高额授权，并让钱包所有者在链上发起撤销。

## 为什么做这个项目

用户使用 DEX 或其他 DeFi 协议时，通常会先调用 ERC20 `approve`，允许协议合约代扣 Token。很多应用为了减少重复签名，会申请接近 `uint256` 最大值的额度。如果 spender 合约或其权限被攻破，尚未撤销的授权就可能成为资产风险。

WalletOps Console 把这条风险链路做成一个可演示的闭环：观察地址 → 读取当前 allowance → 风险分级 → 连接钱包 → `approve(spender, 0)` 撤销。

## 核心能力

- **多钱包观察**：维护 EVM 地址 watchlist，并同时扫描多个观察地址。
- **六条主网扫描**：Ethereum、Arbitrum、Optimism、BNB Smart Chain、Base、Polygon。
- **按需授权检查**：读取“当前非零 ERC20 持仓 × 配置的 known spender”的 `allowance(owner, spender)`。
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
        F["Token x known spender"]
        G["额度分级 + 排序"]
    end

    subgraph Chain["Alchemy RPC + EVM"]
        H["alchemy_getTokenBalances"]
        I["alchemy_getTokenMetadata"]
        J["Multicall3: allowance"]
        K["ERC20: approve spender, 0"]
    end

    A --> B --> D --> E --> H --> I --> F --> J --> G --> B
    B -->|用户点击 Revoke| C
    C -->|钱包确认并支付 gas| K
    K -->|交易回执| C
```

### 授权扫描主线

1. 前端从 Zustand watchlist 取得观察地址，并携带选择的 `chainId` 请求 Next.js Route Handler。
2. 服务端校验地址与支持链，用 Alchemy 取得当前非零 ERC20 余额及 Token metadata；默认最多处理 25 个 Token。
3. 服务端把 Token 与该链的 known spender 做组合。内置列表包含 Permit2、Uniswap、1inch、PancakeSwap 等地址，也支持环境变量扩展。
4. viem 通过 Multicall3 在一次聚合读取中执行这些 `allowance(owner, spender)` 调用。`allowFailure: true` 会把单项 revert 留在单项结果中。
5. 服务端丢弃失败项与零授权，做 `unlimited / high / normal` 分级，按风险降序返回。
6. 当前连接钱包可以调用对应 Token 的 `approve(spender, 0)`；私钥和签名始终留在钱包中。

## 技术栈与选型

| 层 | 技术 | 项目中的作用 |
|---|---|---|
| Web 框架 | Next.js 16 App Router、React 19、TypeScript | Route Handler 承担服务端链上数据聚合，客户端页面承担钱包交互 |
| 钱包接入 | RainbowKit、wagmi 2 | 钱包连接、链状态、写交易和回执等待 |
| EVM 客户端 | viem 2 | 类型安全的 ABI 调用、地址处理、Multicall3 读取 |
| 链上数据 | Alchemy JSON-RPC / Token API | Token 余额、metadata、资产活动和 allowance RPC |
| 状态 | Zustand、TanStack Query | watchlist 客户端状态与 wagmi 查询基础设施 |
| 认证与存储 | Supabase SSR | 生产登录、邮箱 allowlist 和用户级 watchlist 持久化 |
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

当前方案是一个可解释的 MVP，不是全历史授权索引：

- 只检查当前余额非零的 Token；
- 只检查配置过的 known spender；
- 默认只取前 25 个 Token；
- 不查询全部历史 `Approval` 日志；
- `high` 使用 Token 数量阈值，不等同于美元价值风险；
- Token 元数据规则是启发式提示，不是恶意合约审计结论。

完整产品需要增加历史日志索引、未知 spender 发现、价格与资金敞口、协议信誉以及更可靠的 Token 验证数据源。

## Revoke 演示前提

watchlist 可以观察任意地址，但链上撤销只能由 Token owner 自己签名。演示 Revoke 时必须同时满足：

- watchlist 地址与当前连接钱包地址一致；
- 钱包连接到目标授权所在的链；
- 该钱包确实存在扫描范围内的非零授权；
- 钱包有足够原生币支付 gas。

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
    approvals/                         # allowance 扫描与 revoke
    wallets/                           # watchlist 管理
    tokens/                            # ERC20 持仓与 Token 风险提示
    transactions/                      # 资产活动
  api/
    wallets/[address]/approvals/       # known spender allowance 聚合
    wallets/[address]/tokens/          # Alchemy Token API + Token 风险
    wallets/[address]/transactions/    # Alchemy，失败时回退 Etherscan
    watchlist/                         # Supabase / 本地开发 watchlist

lib/
  alchemy-token-api.ts                 # Alchemy RPC 与 viem public client
  token-risk.ts                        # Token 元数据风险纯函数
  chains.ts                            # 支持链与浏览器链接
  api/                                 # API 客户端、错误响应与 CORS
  supabase/                            # SSR 客户端和环境配置
  store/                               # Zustand watchlist store

tests/
  api/                                 # Route Handler 测试
  lib/                                 # 纯函数测试
```

## 当前边界

- 仅支持 EVM；Solana 的 SPL delegate、钱包和 SDK 模型不在本项目范围内。
- 当前数据获取是页面加载、切链或 watchlist 变化时按需请求，不是 WebSocket 实时监听。
- 项目没有 Telegram Bot、NAS worker、webhook 推送、完整缓存或指数退避机制；这些属于后续设计方向。
