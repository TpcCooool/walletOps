# WalletOps Console 模拟面试记录

> 日期：2026-08-21  
> 代码基准：`feature/abi-contract-panel` / `c2edec4`  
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
