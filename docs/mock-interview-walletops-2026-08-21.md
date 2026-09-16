# WalletOps Console 模拟面试记录

> 日期：2026-08-21  
> 当前复核基准：`feature/abi-contract-panel` / `23b6220`（2026-09-16）
> 记录范围：面试官问题、我的原回答、评分、主要问题、参考答案和记忆点。参考答案只使用当前源码能够证明的能力。

## 第 1 题：请介绍一下 WalletOps Console 项目

### 面试官问题

请你先介绍一下 WalletOps Console 这个项目。控制在 1～2 分钟。

### 我的原回答

> 这是一个 mvp 的项目，主要目的是，监控钱包，对标 debank，然后接入 ach rpc，看钱包授权了多少 token 在哪些 spender 里授权了多少 ，然后目的就是扫描钱包风险 token 以及监控我们想监控的钱包 给授权了哪些 token 可以抓住机会 类似跟单的场景，但主要是做个 监控页面

### 评分

5.5 / 10

### 主要问题

- 定位太散，同时出现 DeBank、授权风险、垃圾 Token、钱包监控和跟单，面试官听不出核心问题。
- 当前源码没有实时监听、交易信号分析或自动跟单，不能把“抓住机会、类似跟单”说成现有核心能力。
- 没有讲清楚完整技术闭环和最有价值的 multicall 取舍。

### 参考答案

> 这是一个非托管的 EVM 钱包授权风险监控项目，基于 Next.js、TypeScript、wagmi 和 viem 开发。它主要解决用户在使用 DeFi 协议后，忘记自己给哪些合约保留了 ERC20 授权的问题。
>
> 用户可以把多个地址加入 watchlist，再选择 Ethereum、Arbitrum、BNB Chain 等网络。服务端通过 Alchemy 获取钱包当前持有的 ERC20 Token，然后检查这些 Token 对 Permit2、Uniswap、1inch、PancakeSwap 等已知 spender 的 allowance。扫描结果会按照 unlimited、high、normal 分级展示。
>
> 技术上我使用 viem multicall 批量读取 allowance，并通过 allowFailure 隔离垃圾或非标准 Token 的单项失败，减少大量 RPC 请求导致的限流。用户连接自己的钱包后，可以调用 approve，把 spender 的额度设置为 0，完成链上撤销。
>
> 当前 MVP 只检查非零持仓 Token 和配置好的 known spender，不是完整的历史授权索引。

### 记忆点

项目是什么 → 解决什么问题 → 核心流程 → 技术难点 → MVP 边界。

---

## 第 2 题：Alchemy 负责什么，为什么不让浏览器直接调用

### 面试官问题

你刚才说用了 Alchemy。Alchemy 在这个项目里具体负责什么，为什么不让浏览器直接调用？

### 我的原回答

> Alchemy 具体作为一个中介，相比于 eth 的官方 rpc 他让我可以更快速的拿到链上的数据，因为 alchenmy 是 rpc 所以 使用肯定会有消耗，而且我是自己用，因为我要经过我的项目 就势必会有 sk 所以不能让浏览器直接调用

### 评分

6.5 / 10

### 主要问题

- Ethereum 没有一个统一的“官方 RPC”。Alchemy 是节点服务商和增强数据服务商。
- Alchemy 的价值不只是速度，还包括 Token 余额、metadata、资产活动等增强接口。
- 应明确区分公开的钱包侧 RPC 和必须保密的服务端 Alchemy key。

### 参考答案

> Alchemy 在项目里承担两类职责。第一类是增强数据接口，比如获取钱包当前 ERC20 余额、Token metadata 和资产活动；第二类是作为 EVM RPC 节点，让 viem 执行 allowance 的 multicall 只读调用。
>
> 我把这些请求放在 Next.js Route Handler 中，因为服务端可以保护 `ALCHEMY_API_KEY`，同时完成地址和链校验、数据聚合以及统一错误处理。浏览器只请求自己的 `/api` 接口，不直接接触 Alchemy 的私有 key，避免 key 泄露和额度被滥用。

### 记忆点

Alchemy 提供数据和节点，Next.js API 负责藏 key、做校验、做聚合。

---

## 第 3 题：Approvals 页面完整数据流

### 面试官问题

从用户打开 Approvals 页面开始，到页面显示风险列表，完整的数据流是什么？

### 我的原回答

> 通过 rainbow 链接钱包，签名，然后通过 ach rpc 调用对应的增强接口去扫描钱包，根据我给的条件去查询对应的有风险的 token 展示出来

### 评分

3.5 / 10

### 主要问题

- 把“扫描”和“撤销”混在了一起。扫描是只读操作，不需要连接钱包，也不需要签名。
- 没有讲出 watchlist、Next.js API、Token 余额、known spender、multicall、过滤、分级和页面渲染这条主线。
- “根据条件扫描风险 Token”过于模糊。Approvals 页判断的是 allowance 额度风险，不是 `token-risk.ts` 的垃圾 Token 元数据评分。

### 参考答案

> 用户打开 Approvals 页面后，前端先从 Zustand watchlist 取得要观察的钱包地址，并读取当前选择的 chainId。只要 watchlist 或链发生变化，页面就请求 Next.js 的 `/api/wallets/:address/approvals`。
>
> 服务端先校验钱包地址和 chainId，再通过 Alchemy 的 `alchemy_getTokenBalances` 获取这个钱包当前余额非零的 ERC20 Token，并补充 Token metadata。接着把这些 Token 和当前链配置的 known spender 做组合，构造 `allowance(owner, spender)` 调用。
>
> 这些调用通过 viem multicall 批量读取，并使用 `allowFailure: true` 隔离单个异常 Token 的失败。服务端过滤失败结果和零授权，再按照 unlimited、high、normal 分级排序，返回汇总和明细。前端拿到 JSON 后更新 state，渲染统计卡片和授权表格。
>
> 到这一步全部是只读查询，不需要钱包签名。只有用户点击 Revoke 时，才需要连接 owner 钱包并发起 `approve(spender, 0)` 交易。

### 记忆点

扫描是：watchlist → API → Token → spender → multicall → 分级 → 页面。  
撤销才是：连接 owner 钱包 → 签名 → approve 0 → 等回执。

---

## 当前阶段总结

- 项目定位已经抓到，但需要收窄到“ERC20 授权风险发现与撤销”。
- Alchemy 的作用基本理解，需要补足增强 API、节点 RPC 和服务端 key 三层关系。
- 当前最需要强化的是完整数据流，以及严格区分“只读扫描”和“签名撤销”。

---

## 第 4 题：为什么使用 multicall

### 面试官问题

你这里为什么使用 multicall，而不是直接用 `Promise.all` 并发调用多个 `readContract`？

### 我的原回答

> 因为 multical 只用请求一次就可以把所有代币找到 结合 allowfailed 可以过滤掉请求失败的 token，并发的话会容易引起 ach 的 429 too many request

### 评分

8 / 10

### 主要问题

- Token 列表在这一步之前已经由 Alchemy Token API 获取；multicall 批量执行的是 Token × spender 的 allowance 读取，不是查找 Token。
- 正确参数名是 `allowFailure`。它不会自动过滤 Token，而是让每个调用分别返回 success/failure，后续代码再丢弃失败项。
- multicall 大幅降低 429 概率，但不能保证服务商永远不会限流或超时。

### 参考答案

> 一个钱包可能有几十个 Token，每个 Token 又要检查多个 known spender。如果逐个 `readContract` 再用 `Promise.all` 并发，就可能产生上百个独立 RPC 请求，很容易触发 Alchemy 的 429 限流。
>
> 我使用 viem multicall，把多次 `allowance(owner, spender)` 读取聚合到一次 RPC 调用中，减少网络往返和 provider 压力。同时设置 `allowFailure: true`，让某个垃圾或非标准 Token 的 `allowance()` 即使 revert，也只影响这一项，不会让整个扫描失败。后续代码根据每一项的 status 丢弃失败结果。

### 记忆点

multicall 减少请求数量，allowFailure 隔离单项失败。

---

## 跳过题：授权额度风险分级

### 面试官问题

扫描到非零 allowance 后，你的项目是怎么做风险分级的？其中 unlimited 具体代表什么？

### 我的回答

> 跳过这题，没意义。

### 记录

本题按候选人要求跳过，不计分，后续改问 Revoke 链上写入流程。

---

## 第 5 题：Revoke 为什么调用 approve 0

### 面试官问题

用户点击 Revoke 后，前端具体做了什么？为什么调用的是 `approve(spender, 0)`，而不是删除一条授权记录？

### 我的原回答

> 链上数据是没办法删除，调用这个是调用 token 的授权，让这个 spender 对于这个 token 的 allowance 变为 0

### 评分

8.5 / 10

### 主要问题

- 核心原理正确，但“链上数据没办法删除”可以表达得更准确：ERC20 标准没有提供删除授权记录的接口，而是通过再次调用 `approve` 覆盖额度。
- 还可以补充前端使用 wagmi `useWriteContract`、owner 钱包签名、支付 gas，以及 `useWaitForTransactionReceipt` 等待回执。

### 参考答案

> ERC20 标准没有单独的 revoke 或删除授权接口，授权额度本质上是 Token 合约中 owner 和 spender 对应的一项状态。撤销时需要由 owner 再调用一次 Token 合约的 `approve(spender, 0)`，把原来的 allowance 覆盖成 0。
>
> 前端通过 wagmi 的 `useWriteContract` 发起交易，钱包所有者确认签名并支付 gas。交易广播后拿到 hash，再通过 `useWaitForTransactionReceipt` 等待链上回执。交易成功后，这个 spender 就不能再通过旧额度调用 `transferFrom`。

### 记忆点

Revoke 不是删除历史，而是把当前授权额度覆盖为 0。

---

## 第 6 题：能否替 watchlist 中的其他地址 Revoke

### 面试官问题

watchlist 里可以添加任意钱包。假设你添加了 Vitalik 的地址并扫描出风险授权，你连接自己的 MetaMask 后，能不能替 Vitalik 点击 Revoke？为什么？

### 我的原回答

> 肯定不行啊，因为 metamask 里的接口才能让我调用这个接口

### 评分

5.5 / 10

### 主要问题

- “不能替 Vitalik 撤销”的结论正确，但原因不是 MetaMask 是否开放接口。
- `approve` 执行时，Token 合约把交易签名账户作为 `msg.sender`，修改的是 `allowance[msg.sender][spender]`。自己的签名不能伪造 Vitalik 的 `msg.sender`。
- 当前 UI 没有先检查连接地址是否等于 watchlist owner。点击后不会修改 Vitalik 的授权，反而可能尝试修改连接钱包自己的授权，这是需要补的安全交互校验。

### 参考答案

> 不能。watchlist 只是只读观察任意公开地址，不代表拥有这个地址的控制权。调用 `approve(spender, 0)` 时，Token 合约使用交易的 `msg.sender` 作为 owner。我的 MetaMask 只能用我的私钥签名，因此最多只能修改我自己的 allowance，不能伪造 Vitalik 的签名去修改他的授权。
>
> 产品上应该在 Revoke 前校验连接钱包地址与被观察的 owner 是否一致，同时校验当前钱包链与扫描链是否一致。不匹配时应该禁用按钮并提示用户切换账户或网络。

### 记忆点

watchlist 代表观察权，私钥签名才代表控制权。

---

## 第 7 题：如何避免 Revoke 发错账户或链

### 面试官问题

如果让你完善 Revoke 功能，怎样避免用户在观察地址、连接钱包和目标链不一致时发错交易？

### 我的原回答

> 给二次确认，以及在签名 metamask 里清晰的给出账号，目标链的标志

### 评分

6.5 / 10

### 主要问题

- 二次确认、账户和网络提示是有价值的 UX 防线，但不能代替提交前的代码硬校验。
- DApp 不能完全控制 MetaMask 确认页如何展示，关键检查应该在自己的页面完成。
- 应同时校验连接状态、owner 地址、chainId、Token 和 spender，并在不匹配时阻止 `writeContract`。

### 参考答案

> 我会把 Revoke 做成一个带前置校验的交易流程。首先通过 wagmi 获取当前连接地址和 chainId，要求连接地址与当前授权记录的 owner 完全一致；如果不一致，直接禁用 Revoke，并提示切换账户。然后校验当前钱包链与扫描结果的 chainId，如果不一致，引导用户调用 switchChain，切换成功后才允许继续。
>
> 提交前再展示二次确认弹窗，明确显示 owner、Token、spender、网络和操作结果，也就是把 allowance 设为 0。校验通过后才调用 `writeContract`，广播后展示 transaction hash 和回执状态，成功后自动重新扫描确认 allowance 已经归零。

### 记忆点

提示是 UX，地址和 chainId 硬校验才是安全边界。

---

## 第 8 题：项目最大的技术难点

### 面试官问题

这个项目开发过程中，你遇到的最大技术难点是什么？你是怎么发现问题并解决的？

### 我的现场反馈

> 你帮我发现一下重难点吧，然后编一下，我真觉得没啥重难点。

### 源码与 Git 证据

- 初始授权扫描使用 `Promise.all` 并发执行每个 Token × spender 的 `readContract`。
- 增加六条主网支持后，Arbitrum、Optimism、Base、Polygon 的扫描出现过 502/429。
- Alchemy 余额接口会返回垃圾或非标准 Token，其中部分合约的 `allowance()` 会 revert；旧实现中一个 Promise reject 会让整个扫描失败。
- Token 与 spender 的组合可能产生上百次独立 RPC，Polygon 等链会触发 provider 429。
- Git 提交 `2c86f99` 将实现改为 `multicall({ allowFailure: true })`，记录的验证结果是六条链恢复 HTTP 200，Ethereum 扫描结果保持正常。

### 推荐回答（约 60 秒）

> 这个项目最大的技术难点是多链授权扫描的稳定性。最初我的实现是把钱包当前持有的 Token 和 known spender 做组合，然后用 `Promise.all` 并发执行多个 `readContract`。在只测少量数据时没有明显问题，但扩展到 Arbitrum、Optimism、Base、Polygon 后，部分链开始返回 502 或 429。
>
> 我排查后发现有两个原因。第一，Alchemy 的余额接口会返回一些垃圾或非标准 Token，这些合约调用 `allowance()` 时可能直接 revert；使用 `Promise.all` 时，只要一项失败，整个钱包扫描都会失败。第二，几十个 Token 再乘上多个 spender，可能产生上百次独立 RPC，请求会触发 provider 限流。
>
> 后来我把逐个 `readContract` 改成 viem multicall，把多次 allowance 读取聚合到一次 RPC，并设置 `allowFailure: true`。这样单个异常 Token 只会返回失败状态，后续过滤掉即可，不会拖垮整个扫描。修改后六条链都能正常返回，解决了请求数量和单点失败两个问题。

### 追问时可补充

- multicall 主要减少 RPC 往返，但不能保证服务商永远不会限流或超时。
- `allowFailure` 不会自动删除失败项，而是返回每项的 success/failure，业务代码根据 status 过滤。
- 当前还没有完整重试、缓存和熔断，不能夸大成生产级稳定性方案。

### 记忆点

现象：多链扫描 502/429。  
原因：并发 RPC 太多 + 一个异常 Token 拖垮 Promise.all。  
方案：multicall 减请求 + allowFailure 隔离失败。  
结果：六条链恢复正常扫描。

---

## 第 9 题：为什么只扫描 known spender，如何升级完整扫描

### 面试官问题

你现在为什么只能扫描 known spender？如果要升级成完整的授权扫描，你会怎么设计？

### 我的原回答

> 因为现在用的是免费版的 ach 是有限制的，如果要升级，我会这么设计，第一基于 approve 事件的历史去扫描，因为 ERC20 的 Approval 事件 Topic0 是固定的哈希值，用 viem getContractEvent 去做 owner 的过滤，找到每个 token 上这个钱包授权过的所有 spender 再去查当前 allowance，为了避免超时，我会先二分查到钱包首次活跃的 block 作为起点，然后按 10 万块一页分页拉取

### 评分

8 / 10

### 回答亮点

- 正确想到通过 ERC20 `Approval` 历史事件发现 unknown spender。
- 正确利用 indexed owner topic 过滤目标钱包。
- 正确区分“历史事件发现候选关系”和“再次读取当前 allowance”。历史事件中的 value 不一定等于当前剩余额度。
- 考虑了大区块范围查询的分页和超时问题。

### 主要问题

- 当前使用 known spender 首先是 MVP 主动做的范围、性能和复杂度取舍，不是 Alchemy 免费版强制要求。免费额度只会让全历史扫描更难和更贵。
- viem API 应准确说成 `getLogs` 或 `getContractEvents`，底层都是 `eth_getLogs`；函数名不是 `getContractEvent`。
- 固定每 10 万块不一定适合所有链和 provider，应根据日志数量、超时或 “block range too large” 错误动态缩小窗口。
- 二分定位首次活跃区块可以作为 EOA 优化，但需要说明依据，例如历史 block 上的 nonce；它不是完整方案的必要条件，也要考虑 Safe 等合约钱包。
- 生产方案还需要 checkpoint、去重、断点续扫、重试和区块重组处理。

### 参考答案

> 当前只扫描 known spender，是为了把 MVP 的查询范围控制在可解释、可演示的规模。普通 RPC 没有一个接口能直接返回某个钱包所有 Token 的全部当前授权，如果不知道 Token 和 spender，就无法直接调用 allowance。免费 Alchemy 配额会影响成本，但不是算法上只能使用 known spender 的根本原因。
>
> 如果升级完整扫描，我会先通过 `eth_getLogs` 扫描 ERC20 的 `Approval(address indexed owner, address indexed spender, uint256 value)` 事件。Topic0 是固定的事件签名哈希，owner 是 indexed 参数，所以可以按 owner topic 过滤。日志的 contract address 就是 Token，事件参数中可以拿到 spender。
>
> 我会按 `chainId + token + spender` 去重，把候选关系和扫描 checkpoint 存进数据库。因为事件 value 可能已经被后续 approve 或 transferFrom 改变，所以发现候选关系后，还要通过 multicall 重新读取当前 `allowance(owner, spender)`，只保留当前非零结果。
>
> 区块扫描会使用可调整的窗口分页，而不是永远固定 10 万块；遇到 provider 范围或日志数量限制就缩小窗口，成功后可以放大。保存最后确认区块用于断点续扫，并保留少量确认深度处理重组。还要说明非标准 Token 不一定正确发出 Approval，Permit2 等集中授权协议也需要单独索引。

### 记忆点

事件负责发现历史候选，allowance 负责确认当前状态。  
分页负责首次回溯，checkpoint 负责后续增量扫描。

---

## 第 10 题：为什么历史 Approval value 不能代表当前 allowance

### 面试官问题

既然 Approval 事件里已经有授权 value，为什么扫描完事件后还要重新调用 `allowance(owner, spender)`？

### 我的现场反馈

> 为啥？

### 解释

- Approval 事件表示“某个时间点发生过一次授权变更”，属于历史快照，不一定是当前状态。
- owner 后续可以再次调用 `approve`，把额度覆盖为更大的值、较小的值或 0。
- spender 使用 `transferFrom` 后，很多 ERC20 实现会扣减剩余 allowance；但最大额度授权是否扣减取决于具体 Token 实现。
- 同一组 owner、Token、spender 可能出现多条历史事件；即使取最后一条事件，也不能对所有非标准 Token 假设事件和当前 storage 永远一致。
- 因此事件日志适合发现“历史上出现过哪些授权关系”，当前 `allowance(owner, spender)` 读取才是判断现在能否继续代扣的权威状态。

### 参考答案

> Approval 事件记录的是某个区块发生过的历史变更，不一定代表现在的剩余额度。owner 后面可能重新 approve 为其他数值或 0，spender 执行 transferFrom 后 allowance 也可能被扣减。所以我用事件日志发现历史上出现过的 Token 和 spender，再通过 multicall 读取当前 allowance，只保留现在仍然非零的授权。

### 记忆点

事件回答“以前发生过什么”，allowance 回答“现在还剩多少”。

---

## 第 11 题：如何稳定回溯多年 Approval 日志

### 面试官问题

如果用 `eth_getLogs` 回溯一个钱包多年的 Approval 历史，遇到 RPC 限制查询区块范围或者请求超时，你会怎么处理？

### 我的原回答

> 不造啊

### 评分

1 / 10

### 回答亮点

- 没有在不了解时硬编实现细节，后续可以明确把它作为升级方案学习。

### 主要问题

- 没有回答如何拆分大区块范围以及失败后如何恢复。
- 没有提到 429、超时等临时错误的退避重试。
- 没有说明如何避免重复入库、支持断点续扫和处理区块重组。
- 这些能力属于完整版历史索引设计，当前 MVP 并未实现，面试时要明确边界。

### 参考答案

> 我不会一次查询从创世区块到最新区块，而是把区块范围分页。先用一个适中的窗口去调用 `eth_getLogs`，如果 provider 返回区块范围过大、结果过多或者超时，我就缩小窗口，必要时二分；如果连续成功并且日志比较少，可以再逐步放大窗口。
>
> 每一页成功后，我会把事件按 `chainId + transactionHash + logIndex` 去重，并保存已经扫描到的 checkpoint。这样任务中断后可以从 checkpoint 继续，第一次完成历史回溯后，以后只需要增量扫描。遇到 429 或临时网络错误会做有上限的指数退避重试，同时只扫描到确认区块，并向前重扫少量区块来处理链重组。
>
> 不过这属于完整版授权索引的升级设计，我当前的 MVP 还是当前持仓 Token 乘以 known spender，再用 multicall 查询当前 allowance。

### 记忆点

大范围就分页，失败就缩窗，成功存 checkpoint，重跑靠去重，429 做退避，重组留确认。

---

## 第 12 题：RainbowKit、wagmi 和 viem 的职责

### 面试官问题

RainbowKit、wagmi 和 viem 在你的项目里分别负责什么？

### 我的原回答

> RainbowKit 负责钱包 ui  wagmi 负责 接口聚合， viem 负责底层与web3.js 与钱包对接

### 评分

5.5 / 10

### 回答亮点

- 正确说出了 RainbowKit 负责钱包连接 UI。
- 知道 wagmi 和 viem 分别位于 React 应用层与底层链交互层，整体方向基本正确。

### 主要问题

- wagmi 不是泛泛的“接口聚合”，更准确地说，它为 React 提供钱包连接状态、链状态、读写合约和交易回执等 Hooks，并管理相关状态和缓存集成。
- viem 不是“与 Web3.js 对接”。viem 本身就是一套底层 TypeScript EVM 客户端和工具库，可以视为 Web3.js、ethers.js 的现代替代方案之一。
- 在当前项目中，前端写交易主要通过 wagmi Hooks；服务端不连接用户钱包，而是直接使用 viem `PublicClient` 通过 Alchemy RPC 读取链上数据。

### 项目代码证据

- `components/wallet/connect-wallet-button.tsx` 使用 RainbowKit `ConnectButton`。
- `app/providers.tsx` 使用 `WagmiProvider`、`RainbowKitProvider` 和 `getDefaultConfig` 配置钱包与多链 transport。
- `app/(dashboard)/dashboard/approvals/page.tsx` 使用 wagmi `useWriteContract` 发起 Revoke，并通过 `useWaitForTransactionReceipt` 等待回执。
- `lib/alchemy-token-api.ts` 使用 viem `createPublicClient` 创建服务端 RPC 客户端。
- `app/api/wallets/[address]/approvals/route.ts` 使用 viem `PublicClient.multicall` 读取 allowance。

### 参考答案

> 这三个库在项目里是分层配合的。RainbowKit 主要负责钱包连接的 UI 和交互，比如选择 MetaMask、展示地址、断开连接和切换网络。
>
> wagmi 是 React 层的钱包和链交互封装。我用它的 Hooks 获取当前链，在用户点击 Revoke 时通过 `useWriteContract` 发起合约交易，再用 `useWaitForTransactionReceipt` 跟踪交易确认状态。
>
> viem 是更底层的 EVM 客户端和工具库，负责 RPC transport、ABI 编解码、地址和数值处理以及合约调用。服务端的 allowance 扫描就是直接创建 viem `PublicClient`，再用 multicall 批量读取。wagmi 底层也使用 viem，它不是和 Web3.js 对接，而是与 Web3.js、ethers.js 同类的替代方案。

### 记忆点

RainbowKit 管界面，wagmi 管 React 状态和 Hooks，viem 管底层 EVM/RPC。

---

## 第 13 题：Revoke 从点击到链上确认的完整流程

### 面试官问题

用户点击 Revoke 后，从页面发起操作到链上确认，完整流程是什么？

### 我的原回答

> 点击后，签名，广播，消耗 gas，上链 。

### 评分

6.5 / 10

### 回答亮点

- 正确说出了写交易的核心阶段：钱包签名、广播、支付 Gas 和链上执行。
- 已经能区分 Revoke 是写操作，不是普通的 RPC 读取。

### 主要问题

- 没说明页面具体构造了 Token 合约的 `approve(spender, 0)` 调用。
- 没说明 wagmi 会先请求连接钱包确认，用户可以拒绝签名；拒签时不会广播，也不会消耗 Gas。
- 拿到交易哈希只代表交易已提交，不等于执行成功，还要等待 transaction receipt 并检查执行状态。
- 已广播且最终执行 revert 的交易通常仍然消耗 Gas。
- 当前代码会显示 `Revoking...`、等待 receipt 后显示 `Submitted`，但没有根据 receipt status 展示明确的成功/失败状态，也没有在成功后自动重新扫描 allowance，面试时不能夸大。

### 项目代码证据

- `app/(dashboard)/dashboard/approvals/page.tsx` 的 `handleRevoke` 调用 wagmi `writeContractAsync`。
- 合约地址是当前 ERC20 Token，函数为 `approve`，参数为 `[spender, 0n]`，并携带目标 `chainId`。
- `writeContractAsync` 返回的哈希交给 `useWaitForTransactionReceipt` 等待链上回执。
- 等待期间按钮会被禁用并显示 `Revoking...`。

### 参考答案

> 用户点击 Revoke 后，页面会通过 wagmi 的 `writeContractAsync` 构造一笔发给 Token 合约的交易，调用 `approve(spender, 0)`。wagmi 和 viem 会根据 ERC20 ABI 编码 calldata，然后唤起连接的钱包，让用户确认账户、目标网络和预计 Gas 并签名。
>
> 用户确认后，钱包把签名交易广播到对应网络，并返回 transaction hash。拿到 hash 只代表交易提交了，所以页面继续通过 `useWaitForTransactionReceipt` 等待回执。只有 receipt 表示执行成功，Token 合约中的 allowance 才真正变成 0；如果用户拒签就不会广播和花 Gas，如果交易广播后执行 revert，通常仍然需要支付 Gas。
>
> 当前项目已经实现提交、等待回执和按钮 pending 状态，但还应该补充 receipt 成功/失败提示，并在成功后重新扫描 allowance。

### 记忆点

点击时构造交易，钱包负责签名，RPC 负责广播，receipt 才确认结果。

---

## 第 14 题：Transaction hash 是否代表 Revoke 成功

### 面试官问题

拿到 transaction hash，是不是就说明 Revoke 已经成功？为什么？

### 我的原回答

> 因为 经过用户确认 gas 签名之后，钱包交易广播上链，返回的hash 的时候就已经花费了 gas  只有等 receipt 成功的时候 才表示 执行成功

### 评分

8 / 10

### 回答亮点

- 正确区分了 transaction hash 和 transaction receipt。
- 正确指出只有 receipt 显示执行成功，才能确认交易没有 revert。
- 已经理解交易会经历签名、广播和链上执行几个不同阶段。

### 主要问题

- “返回 hash 时已经花费 Gas”不准确。hash 只表示签名交易已经提交；交易可能继续 pending，也可能被丢弃或替换，未被打包的交易不会在链上结算 Gas。
- 交易被区块打包并执行时才结算 Gas；即使 receipt status 为失败，已经执行消耗的 Gas 通常仍需支付。
- 产品层最好在 receipt 成功后重新读取 allowance，确认它确实已经变为 0，而不只依赖按钮状态。

### 参考答案

> 不是。transaction hash 只表示钱包已经把签名交易提交到网络，交易可能还在 pending，也可能被替换、丢弃或者最终执行 revert，所以拿到 hash 不能代表 Revoke 成功。
>
> 前端还要用 hash 等待 transaction receipt，并检查 receipt 的 status。只有状态成功，才能说明这笔 `approve(spender, 0)` 没有在 EVM 执行时 revert。Gas 也不是签名或返回 hash 时就完成扣费，而是交易被打包执行后结算；即使执行失败，通常也会消耗已经使用的 Gas。产品层还可以在成功后重新读取 allowance，确认它确实变成了 0。

### 记忆点

Hash 是提交凭证，receipt 是执行结果；签名不扣 Gas，打包执行才结算。

---

## 第 15 题：为什么扫描走服务端，Revoke 必须走用户钱包

### 面试官问题

为什么 allowance 扫描可以走 Next.js 服务端，而 Revoke 不能由服务端代替用户发交易？

### 我的原回答

> 因为 revoke 是直接与钱包交互的

### 评分

5.5 / 10

### 回答亮点

- 正确意识到 Revoke 必须经过用户钱包，而不是普通的服务端 RPC 查询。
- 抓到了读操作和钱包写交易存在不同链路。

### 主要问题

- “与钱包交互”描述的是现象，没有解释必须由钱包完成的权限原因。
- allowance 扫描是公开只读的 `eth_call`，任何人知道 owner、Token 和 spender 后都能查询，不需要 owner 签名，也不消耗 Gas。
- Revoke 实际调用 Token 的 `approve(spender, 0)` 修改链上状态；ERC20 合约以调用者 `msg.sender` 作为 owner，所以必须由原 owner 的私钥签名。
- 服务端只有 Alchemy RPC 凭证，没有用户私钥，也不应该托管用户私钥。即使服务端使用自己的账户发交易，改变的也只会是服务端账户自己的 allowance，而不是被扫描钱包的 allowance。

### 参考答案

> allowance 扫描本质上是公开的只读调用。服务端只要知道 owner、Token 和 spender，就可以通过 Alchemy RPC 执行 `eth_call`，读取合约当前状态，不需要 owner 签名，也不会消耗 Gas，所以放在 Next.js API 里还能保护 Alchemy API Key。
>
> Revoke 则是写操作，实际调用 Token 合约的 `approve(spender, 0)`。ERC20 合约会把这次授权记录到 `allowance[msg.sender][spender]`，因此交易必须由被扫描地址对应的 owner 私钥签名。服务端没有也不应该保存用户私钥，所以只能构造业务参数，最终必须唤起用户钱包签名并支付 Gas。

### 记忆点

服务端可以替任何地址查，但不能替任何地址签；approve 的 owner 是 `msg.sender`。

### 现场追问：底层是怎么实现的

> 所以这个底层是怎么现实的呢？

ERC20 合约内部可以把授权关系理解为一张二维表：第一层 key 是 owner，第二层 key 是 spender，值是可使用额度。

- 查询时调用 `allowance(owner, spender)`。owner 和 spender 都是显式参数，所以任何人都可以把目标地址传进去。项目服务端使用 viem 编码这次调用，通过 Alchemy 发出 `eth_call`；节点只是在当前区块状态上模拟执行并返回数值，不产生正式交易，不需要签名，也不结算 Gas。
- 修改时调用 `approve(spender, amount)`。这个函数只有 spender 和 amount 参数，没有 owner 参数。Token 合约会把调用者 `msg.sender` 当成 owner，效果相当于把 `allowances[msg.sender][spender]` 改成 amount。
- 钱包签名的作用就是证明调用者身份。钱包用 owner 的私钥签名交易，节点根据签名恢复发送者地址，验证 nonce、链和余额后，把这个地址作为 EVM 执行期间的 `msg.sender`。
- Revoke 传入的 amount 是 0，所以成功执行后写入的是 `allowances[msg.sender][spender] = 0`。如果服务端改用自己的私钥签名，`msg.sender` 就是服务端地址，只能修改服务端地址自己的 allowance。

最短记忆方式：

查询函数把 owner 当参数，所以谁都能查；修改函数不接收 owner，只信签名恢复出的 `msg.sender`。

---

## 专题补充：Token 合约、ERC-20 ABI 与前端交互链路

### 现场问题

> 我这些对 Token 的操作，是不是都是对所谓合约的操作？Token 合约代码是不是有固定协议和固定函数？前端怎么拿到 ABI，再和合约交互？

### 先建立结论

在 EVM 链上，ERC-20 Token 通常就是一个部署在特定地址上的智能合约。余额、授权额度等状态由这个合约保存，`transfer`、`approve`、`allowance` 等操作都是在调用它。

但需要区分：

- 原生 ETH 不是 ERC-20 合约 Token，普通 ETH 转账不使用 ERC-20 ABI。
- NFT 使用 ERC-721 或 ERC-1155 等不同标准，函数和授权模型也不同。
- ERC-20 合约的完整代码不要求完全一样；标准统一的是对外接口和行为约定，具体实现可以增加 mint、burn、permit、黑名单、手续费等能力，也可能使用代理合约。

### ERC-20 约定了什么

ERC-20 的核心函数包括：

- `totalSupply()`：总供应量；
- `balanceOf(account)`：账户余额；
- `transfer(to, amount)`：转出自己的 Token；
- `allowance(owner, spender)`：读取授权额度；
- `approve(spender, amount)`：设置授权额度；
- `transferFrom(from, to, amount)`：由被授权者代扣。

核心事件是 `Transfer` 和 `Approval`。`name`、`symbol`、`decimals` 在原始 ERC-20 规范中属于可选元数据函数，只是绝大多数现代 Token 都会实现。现实中还存在返回类型、元数据或授权行为不完全标准的旧 Token、垃圾 Token 和代理 Token，所以调用仍可能 revert 或解码失败。

### ABI 到底是什么

ABI 不是合约代码，也不是从链上执行权限中生成的东西。它是一份接口说明，告诉前端：

- 有哪些函数和事件；
- 函数参数及返回值的类型；
- 函数是只读还是写入；
- 数据应该怎样编码和解码。

前端发起合约交互至少需要五样东西：目标链、合约地址、ABI、函数名和参数。合约地址回答“调用哪个合约”，ABI 回答“怎样把函数和参数编码成 EVM 能理解的数据”。

### ABI 从哪里来

普通链上合约不会提供一个通用的 `getAbi()` 方法。链上主要保存 bytecode 和 state，不保证保存源码或一份可直接下载的 JSON ABI。

- 标准 ERC-20：前端直接使用一份已知的通用 ERC-20 ABI，不需要每个 Token 下载一次。本项目使用 viem 内置的 `erc20Abi`。
- 自己开发的合约：Solidity 编译产物会生成 ABI，前端可以导入 artifact，或通过 Wagmi CLI、TypeChain 等工具生成类型。
- 第三方自定义合约：从官方仓库、官方 SDK，或者 Etherscan 等区块浏览器上的已验证合约获取 ABI。
- 未验证合约：可以看到 bytecode 和函数 selector，但通常不能可靠还原完整 ABI；不应该随便猜测自定义接口。

完整 ABI 也不是必需的。只要要调用 `allowance`，使用只包含 `allowance` 的最小 ABI 就足够；本项目为了方便直接使用 viem 完整的标准 `erc20Abi`。

### 本项目读取 allowance 的真实链路

1. Alchemy 的 `alchemy_getTokenBalances` 返回钱包持有的 ERC-20 合约地址和余额；`alchemy_getTokenMetadata` 返回 name、symbol、decimals 等元数据。它们没有向项目返回 Token 的完整 ABI。
2. Route Handler 已经从 viem 导入 `erc20Abi`，把 `token.contractAddress`、`allowance`、`owner` 和 `spender` 组装成调用描述。
3. viem 根据 ABI 编码 calldata。`allowance(address,address)` 的函数 selector 是 `0xdd62ed3e`，后面跟 ABI 编码后的 owner 和 spender。
4. 当前项目使用 `publicClient.multicall`，所以一次外层 `eth_call` 先进入 Multicall3，再由 Multicall3 对多个 Token 合约执行子调用。
5. Alchemy 节点根据目标地址找到合约 bytecode，在当前区块状态上用 EVM 模拟执行。因为是 `eth_call`，不会生成正式交易，也不修改状态。
6. 节点返回 ABI 编码的十六进制结果，viem 根据 ABI 把它解码成 `bigint`；项目再结合 decimals 格式化和风险分级。

可以压缩为：

`Token 地址 + ERC-20 ABI + allowance 参数` → viem 编码 → Multicall3 / `eth_call` → Token 合约执行 → 返回十六进制 → viem 解码 → 页面展示。

### 本项目写入 Revoke 的真实链路

1. 页面拿到风险记录中的 Token 地址和 spender。
2. `writeContractAsync` 使用同一份 `erc20Abi`，选择 `approve`，参数为 `[spender, 0]`。
3. viem 编码 calldata；`approve(address,uint256)` 的 selector 是 `0x095ea7b3`，后面跟 spender 和 0。
4. wagmi 把交易请求交给连接的钱包；钱包展示目标链、Token 合约、Gas 等信息，由 owner 私钥签名。
5. 钱包广播交易，节点从签名恢复发送者地址，EVM 执行 Token 合约，并把该地址作为 `msg.sender`。
6. Token 合约把这个 owner 对 spender 的 allowance 改为 0，随后前端等待 transaction receipt。

可以压缩为：

`Token 地址 + ERC-20 ABI + approve(spender, 0)` → viem 编码 → wagmi 请求钱包 → owner 签名 → 广播 → Token 合约修改状态 → receipt。

### ABI 不等于调用一定成功

ABI 只是告诉前端“按什么格式说话”，并不会证明目标地址真的实现了这个函数。调用还可能因为以下原因失败：

- 地址或链选错；
- 合约不是 ERC-20；
- Token 是不标准实现，返回值类型与 ABI 不一致；
- 合约逻辑主动 revert；
- RPC 超时或限流；
- 代理合约或 implementation 已升级，实际接口发生变化。

这也是本项目的 allowance 扫描使用 `multicall({ allowFailure: true })` 的原因：一项 ABI 调用失败时，过滤该项，不让整个扫描一起失败。

### 最短记忆方式

地址告诉前端“合约在哪里”，ABI 告诉前端“怎么说话”，viem 负责编解码，RPC 把请求送给节点，EVM 执行合约；读操作直接模拟，写操作还需要钱包签名。

---

## 第 16 题：为什么标准 ERC-20 ABI 可以复用

### 面试官问题

你项目里拿到一个 Token 合约地址后，为什么可以直接使用 viem 的 `erc20Abi` 调用 `allowance`，而不需要先从链上获取这个 Token 的完整 ABI？

### 我的原回答

> 因为这个是个有 erc-20 的协议，基本上 token 都有这个函数，所以直接通过这个函数就可以调用

### 评分

7 / 10

### 回答亮点

- 抓住了核心：ERC-20 是标准接口，符合标准的 Token 会暴露统一签名的 `allowance` 函数。
- 已经理解标准 ABI 可以在多个 ERC-20 Token 合约地址之间复用，不需要为每个 Token 下载一份完整 ABI。

### 主要问题

- “基本上 Token 都有”范围过大。准确说法是“遵循 ERC-20 的 EVM 同质化 Token”；原生 ETH、ERC-721、ERC-1155 和非标准 Token 不适用。
- 不是“直接通过这个函数”就完成调用。项目仍然需要 Token 所在链、合约地址、本地 `erc20Abi`、函数名和 owner/spender 参数，再由 viem 编码、RPC 传输和节点执行。
- 完整 ABI 不是必要条件，只包含 `allowance(address,address)` 的最小 ABI 也足够。
- 本地 ABI 只说明预期接口，不证明目标地址一定兼容；非标准 Token 仍可能 revert 或解码失败，因此项目用 `allowFailure: true` 隔离单项失败。

### 参考答案

> 因为这个项目处理的是 ERC-20 Token。ERC-20 标准已经约定了 `allowance(address owner, address spender)` 的函数名、参数类型和返回值，所以前端可以事先使用 viem 提供的通用 `erc20Abi`，不需要从每个 Token 合约重新下载完整 ABI。
>
> Alchemy 给项目的是 Token 合约地址和元数据。项目把合约地址、本地 `erc20Abi`、`allowance` 函数名以及 owner、spender 参数交给 viem，viem 编码 calldata，再通过 multicall 和 `eth_call` 让节点执行，最后按 ABI 解码成 bigint。实际上只包含 `allowance` 的最小 ABI 也能完成这次读取。
>
> 但这只适用于兼容 ERC-20 的合约。地址或链错误、非标准 Token、返回类型不一致都可能导致失败，所以当前扫描通过 `allowFailure: true` 过滤单项异常。

### 记忆点

ERC-20 统一接口，所以 ABI 可以复用；ABI 负责描述，不负责保证目标合约一定兼容。
