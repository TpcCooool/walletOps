# WalletOps Console 项目业务说明与改造建议

本文基于当前 `web3-contract-dashboard` 项目代码与文档梳理，用于明确这个项目现在已经做到什么程度、是否还需要改造、应该如何包装成更有简历竞争力的 Web3 项目，以及面试或演示时应该怎么操作。

## 一句话结论

这个项目已经不只是普通的 Web3 Dashboard，而是已经改造成了一个比较完整的 **ERC20 Approval Risk Monitor + Revoke 钱包授权安全风控工具**。

从简历加分角度看，不建议再推翻重做新项目。更好的做法是：保留当前项目主线，把它明确包装为“钱包授权风险扫描与链上撤销工具”，再补少量高性价比功能，例如风险详情页、风险评分说明、演示数据模式、spender 规则配置展示。这样比继续做泛泛的资产看板更有 Web3 实战含金量，也更容易在面试中讲清楚业务闭环。

## 当前项目定位

当前项目可以定位为：

> 面向 Web3 钱包运营和个人用户的钱包安全风控控制台。用户可以维护一组关注钱包，系统读取钱包持有的 ERC20 Token，针对 Uniswap、1inch、PancakeSwap、Permit2 等已知 spender 扫描当前 `allowance(owner, spender)` 授权额度，识别无限授权和大额授权风险，并支持用户连接钱包后直接发起 `approve(spender, 0)` 完成链上撤销。

这个定位比“钱包资产 Dashboard”更强，因为它覆盖了 Web3 前端岗位更看重的能力：钱包连接、多链读取、链上合约读写、交易确认、风险规则、服务端 RPC 聚合、真实用户安全场景。

## 当前已经完成的业务模块

### 1. 钱包 Watchlist

项目已经有 `/dashboard/wallets` 页面，用于管理需要监控的钱包地址。用户可以添加任意 EVM 地址，并设置标签，例如 Main Wallet、Airdrop Wallet、Team Wallet。页面还提供了 Vitalik 地址作为 demo wallet。

Watchlist 数据通过 Zustand 管理，接口层支持 Supabase 存储或本地 fallback。这个模块的业务意义是：用户不一定只监控自己连接的钱包，也可以监控多个公开地址或运营钱包，因此它更像“钱包运营控制台”，而不是单钱包 DApp。

### 2. Token Portfolio

项目已经有 `/dashboard/tokens` 页面，通过 Alchemy Token API 获取关注钱包在当前链上的 ERC20 余额，并做聚合展示。

这个模块还加入了 `token-risk.ts` 风险规则，用于识别疑似 spam token 或 phishing token。判断逻辑包括空投、领奖、claim、http、t.me、中奖、福利等高风险关键词，也会对仿冒主流资产名称的 token 给出 warning。这个功能可以作为钱包安全产品的辅助能力：不仅看资产，还提示哪些资产可能是垃圾币或钓鱼诱导。

### 3. Approval Risk Monitor

项目最核心的模块已经是 `/dashboard/approvals`。它会对 Watchlist 中的钱包逐个执行授权扫描。

当前扫描逻辑是：先用 Alchemy 获取钱包当前持有的 ERC20 Token，再针对每个 token 和一组已知 spender 调用 ERC20 `allowance(owner, spender)`，最后过滤掉 allowance 为 0 的记录，对剩余授权做风险分级。

目前内置的 spender 包括 Uniswap Permit2、Uniswap V3 Router、Uniswap Universal Router、1inch Aggregation Router、PancakeSwap Router 等，并且支持通过环境变量 `APPROVAL_KNOWN_SPENDERS` 继续追加自定义 spender。

风险等级目前分为三类：`unlimited`、`high`、`normal`。无限授权会标红，大额授权会标橙色，普通授权会标绿色。页面还会展示扫描 token 数量、spender 数量、授权总数、无限授权数量、高风险数量和普通授权数量。

这部分已经是项目的核心加分点，因为它不是单纯调用 API 展示数据，而是完成了“链上读取 → 风险识别 → 用户决策 → 链上撤销”的业务闭环。

### 4. Revoke 链上撤销

项目已经在 Approvals 页面实现了 Revoke 按钮。用户连接钱包后，可以对某条授权记录发起 ERC20 `approve(spender, 0)` 调用，把指定 spender 的授权额度清零。

代码中使用 wagmi 的 `useWriteContract` 发起交易，并用 `useWaitForTransactionReceipt` 等待交易确认。这个实现能体现真实 Web3 前端能力：不是只读链上数据，而是能调用钱包签名、发送交易、跟踪交易状态。

### 5. Transaction Activity

项目已经有 `/dashboard/transactions` 页面，用于查看关注钱包的近期链上活动。优先使用 Alchemy `alchemy_getAssetTransfers`，如果不可用再 fallback 到 Etherscan API。

这个模块可以用于辅助风险判断，例如用户查看某个钱包最近是否和陌生合约交互，是否有 NFT、ERC20、native transfer 等行为。

### 6. Quick Transfer

Overview 页面中已经有 Quick Transfer，可以用连接钱包发送 native token。它不是项目核心，但能证明项目已经具备基础写交易能力。

## 是否已经改造完成

从“简历项目可展示”的角度看，当前已经基本改造完成。它已经具备一个 Web3 项目的核心闭环：

用户添加钱包 → 读取链上资产 → 扫描 ERC20 授权 → 识别风险 → 连接钱包 → 发起 revoke → 等待交易确认 → 用户回到页面验证风险降低。

这个闭环比普通的“连接钱包 + 展示余额 + 展示交易列表”更有说服力，所以项目方向已经是对的。

不过从“面试更有冲击力”的角度看，它还有几个可以快速增强的点。这些增强不需要推翻架构，也不需要写复杂智能合约，但能让项目更像一个完整的安全产品。

## 推荐改造方向

### 推荐方向：从 WalletOps Console 升级为 Wallet Security Guard

建议项目对外包装名可以从 `WalletOps Console` 升级为：

> Wallet Security Guard — ERC20 授权风险扫描与撤销控制台

业务核心不变，但表达上更突出“安全风控”。在简历和面试中，安全风控比普通运营看板更容易让面试官觉得项目有业务价值。

### 不建议做的方向

不建议再改成 NFT Marketplace、Launchpad、Swap、简单 DAO 投票这些常见项目。原因是这些项目重复度高，且要么需要合约配套，要么很容易变成模板项目。你当前项目已经有更强的差异化：钱包安全、授权治理、多钱包监控、真实链上 revoke。

也不建议短期内承诺“扫描所有历史 Approval 事件”。当前项目明确说明 MVP 只扫描“当前持有 token × 已知 spender”的当前 allowance，这个边界是合理的。完整历史授权索引需要额外依赖 Alchemy Transfers、Moralis、Covalent 或自己建索引服务，工作量会明显上升。

## 最值得补的 4 个小改造

### 1. 增加 Risk Detail 抽屉或详情页

现在 Approvals 页面已经有表格，但每条风险记录的解释比较短。建议点击某条授权后展示一个详情抽屉，内容包括 token 地址、spender 地址、spender 标签、授权额度、风险原因、推荐动作、Explorer 链接。

这个功能很快能做完，但面试表达会更完整：不是只给一个红色标签，而是把风险解释和用户动作组织成决策流程。

### 2. 增加 Dashboard 级风险评分

Overview 可以增加一个“Wallet Security Score”，比如 0 到 100 分。规则可以很简单：无限授权扣分，高额授权扣分，spam token 扣分，最近合约交互过多扣分。

这个功能不要求绝对准确，重点是体现“规则引擎”和“风险建模”。简历里可以写“设计钱包风险评分规则，引导用户优先处理高风险授权”。

### 3. 增加 Demo Mode

链上真实数据不稳定，某些钱包可能没有可扫描授权，面试演示时容易出现空列表。建议增加一个 Demo Mode 或 mock wallet 数据按钮，展示几条固定的 unlimited approval、high approval、normal approval。

这个功能非常适合面试演示。即使没有真实钱包授权，也能稳定讲完整业务流程。

### 4. 增加 Spender Registry 配置展示

现在已知 spender 写在 API route 中，也支持环境变量配置。建议加一个只读页面或 Settings 区块，展示当前内置 spender registry：Uniswap、1inch、PancakeSwap、Permit2 等，每个 spender 对应链、地址、风险说明。

这个功能可以强调项目不是硬编码一条规则，而是有“spender 风险规则库”的产品意识。

## 建议的最终业务流程

### 业务背景

Web3 用户在使用 DEX、聚合器、NFT 市场、DeFi 协议时，经常会给合约授权 ERC20 Token 使用权限。很多协议默认请求无限授权，用户使用后往往不会撤销。如果 spender 合约被攻击、私钥泄露、钓鱼网站诱导用户授权，用户钱包中的 token 就可能被转走。

因此，这个项目的业务目标是：帮助用户发现钱包里仍然存在的高风险 ERC20 授权，并提供可执行的撤销入口。

### 目标用户

目标用户可以分为三类。第一类是普通 Web3 用户，他们需要定期检查自己钱包是否存在历史无限授权。第二类是空投、DeFi、链上交互频繁的用户，他们会连接很多协议，更容易残留高风险授权。第三类是 Web3 运营或安全团队，他们需要监控多个运营钱包、团队钱包或公开地址的资产和授权风险。

### 核心闭环

项目的核心闭环是：

用户维护 Watchlist，系统读取钱包 token，系统检查这些 token 对已知 spender 的当前 allowance，风险规则把授权分成 unlimited、high、normal，用户查看风险详情，连接自己的钱包，点击 revoke，钱包弹出签名，交易上链后授权被清零。

这就是一个完整的 Web3 安全产品流程。

## 本地运行与操作方式

### 1. 安装依赖

在项目目录执行：

```bash
npm install
```

如果当前机器已经安装过依赖，可以跳过。

### 2. 配置环境变量

复制环境变量示例：

```bash
cp .env.example .env.local
```

至少建议配置：

```bash
ALCHEMY_API_KEY=你的 Alchemy Key
NEXT_PUBLIC_SUPABASE_URL=你的 Supabase URL，可选
NEXT_PUBLIC_SUPABASE_ANON_KEY=你的 Supabase anon key，可选
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=你的 WalletConnect Project ID，可选
```

如果不配置 Supabase，本地 demo 可以走本地登录和本地存储 fallback。Alchemy Key 建议配置，因为 Tokens、Approvals、Transactions 都依赖链上数据读取。

### 3. 启动项目

```bash
npm run dev
```

打开：

```txt
http://localhost:3000
```

### 4. 登录

本地开发环境可以使用本地管理员登录：

```txt
账号：admin
密码：admin
```

生产环境不应该使用这个本地登录方式。

### 5. 添加监控钱包

进入 `/dashboard/wallets`。

可以手动输入任意 EVM 地址，也可以使用页面提供的 Vitalik demo wallet。添加后，这个地址会进入 Watchlist，后续 Tokens、Approvals、Transactions 都会围绕 Watchlist 中的钱包执行。

### 6. 查看 Token Portfolio

进入 `/dashboard/tokens`。

页面会根据当前连接或选择的链，读取 Watchlist 钱包的 ERC20 Token，并按 token 聚合展示余额。Spam 或 Warning token 会被风险标签标记，疑似 spam token 默认隐藏，可以手动显示。

演示时可以重点讲：这个页面不是只展示余额，还做了 token 风险初筛，避免用户被空投垃圾币或钓鱼 token 干扰。

### 7. 扫描授权风险

进入 `/dashboard/approvals`。

先选择要扫描的链，例如 Ethereum、Polygon、Optimism、Arbitrum、Base 或 BNB Smart Chain。页面会对 Watchlist 钱包执行授权扫描。

扫描结果会展示总授权数量、无限授权数量、高风险授权数量和普通授权数量。表格中每行代表某个 token 对某个 spender 的当前授权额度。

风险含义如下：

```txt
unlimited：接近最大 uint256 的无限授权，如果 spender 出问题，风险最高
high：大额授权，例如大于等于 100,000 token，需要用户复查
normal：有限额度且低于高风险阈值
```

需要注意：当前 MVP 扫描的是“钱包当前持有的 token”对“已知 spender 列表”的当前 allowance，不是全历史 Approval 事件索引。这个边界应在面试中主动说明，反而能体现你对链上数据来源和索引成本的理解。

### 8. 执行 Revoke

如果扫描到授权记录，并且该钱包是你当前连接钱包控制的地址，可以点击 Revoke。

系统会调用当前 token 合约的：

```solidity
approve(spender, 0)
```

钱包会弹出签名确认。确认后，页面会等待交易 receipt。交易成功后，该 spender 对该 token 的授权额度会被清零。

演示时可以讲：这个动作是非托管的，项目不会保存用户私钥，也不会代发交易，所有写操作都由用户钱包签名完成。

### 9. 查看交易记录

进入 `/dashboard/transactions`。

页面会读取 Watchlist 钱包近期链上活动，包括 native transfer、ERC20、ERC721、ERC1155 等类型。这个页面可以作为风险排查辅助，例如检查某个钱包最近是否频繁和陌生合约交互。

## 面试讲解方式

可以按下面顺序讲：

第一步，说明问题背景：Web3 用户常常给 DEX 或 DeFi 协议无限授权，历史授权长期残留，是常见安全风险。

第二步，说明你的产品方案：我做了一个钱包安全控制台，可以监控多个钱包，读取它们当前持有的 token，再扫描这些 token 对已知 spender 的授权额度。

第三步，说明技术实现：服务端通过 Alchemy 获取 token balances，再用 viem publicClient multicall 批量调用 ERC20 `allowance(owner, spender)`，减少 RPC 并发压力；客户端用 wagmi/RainbowKit 连接钱包，并通过 `useWriteContract` 调用 `approve(spender, 0)` 完成 revoke。

第四步，说明风险规则：无限授权是最高风险，大额授权是高风险，普通授权是低风险；同时 Tokens 页面也做了 spam token 识别。

第五步，说明边界和后续规划：当前 MVP 扫描当前持仓 token 和已知 spender，不做全历史 Approval 索引。后续可以接入 Approval event indexing、spender reputation、交易 simulation 和风险评分。

## 简历推荐写法

```markdown
### Wallet Security Guard 钱包授权安全风控控制台

**前端开发** | 2026.05 - 2026.06

- 基于 Next.js App Router + TypeScript + RainbowKit + wagmi 构建非托管 Web3 钱包安全控制台，支持多钱包 Watchlist、多链切换与链上数据聚合
- 使用 Alchemy Token API 获取钱包 ERC20 持仓，并通过 viem multicall 批量读取 `allowance(owner, spender)`，实现针对 Uniswap、1inch、PancakeSwap、Permit2 等已知 spender 的授权风险扫描
- 设计 ERC20 授权风险规则，将无限授权、大额授权和普通授权分级展示，帮助用户快速定位高风险 token-spender 关系
- 实现链上 Revoke 闭环，用户连接钱包后可直接调用 ERC20 `approve(spender, 0)` 清除授权，并通过 `useWaitForTransactionReceipt` 跟踪交易确认状态
- 增加 spam/phishing token 风险识别规则，对空投、claim、仿冒主流资产等可疑 token 进行标记和隐藏，提升钱包资产页的安全辅助能力
- 封装多链 RPC、Explorer 链接、Watchlist 状态管理和 API 错误响应模块，提升项目可维护性与扩展能力
```

如果简历空间有限，也可以压缩成四条：

```markdown
- 基于 Next.js + wagmi + viem + RainbowKit 构建钱包授权安全控制台，支持多钱包 Watchlist 和多链授权风险扫描
- 使用 Alchemy Token API + viem multicall 批量读取 ERC20 `allowance(owner, spender)`，识别无限授权与大额授权风险
- 实现 Revoke 链上操作，调用 `approve(spender, 0)` 清除高风险授权，并跟踪交易确认状态
- 设计 spam token 与 spender 风险规则，形成资产读取、风险识别、用户决策、链上撤销的完整 Web3 安全闭环
```

## 后续开发优先级

最高优先级是加 Demo Mode。原因是它能保证面试演示稳定，不依赖真实钱包是否刚好存在高风险授权。

第二优先级是加 Risk Detail 抽屉。原因是实现成本低，但产品完整度提升明显。

第三优先级是加 Wallet Security Score。原因是它能让项目从“表格工具”升级为“风控产品”。

第四优先级是把 spender registry 从 API route 抽到独立配置文件，并在 Settings 页面展示。原因是它能让代码结构和业务规则更清晰。

不建议近期优先做完整历史 Approval 索引，除非你准备投入更多时间接入第三方索引服务或自己维护链上事件索引。

## 当前项目检查备注

我检查项目时发现，仓库当前已有一些未提交修改，包括 Tokens 风险识别相关文件、docs/project-structure.md 和测试文件等。这些看起来像是已有改造内容，不建议在没有确认的情况下回滚。

我也尝试运行了 `npm run test:run`，但当前环境中 Vitest 启动失败，原因是 rolldown 缺少 Linux arm64 optional native binding。错误信息提示这是 npm optional dependencies 相关问题，通常可以通过重新安装依赖解决，例如重新执行 `npm install`。这不是业务代码本身的测试失败。
