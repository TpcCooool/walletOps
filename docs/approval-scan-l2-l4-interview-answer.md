# ERC20 授权扫描 L2–L4 进阶方案（面试应答版）

> 核心原则：历史 `Approval` 事件只负责发现候选的 Token 和 Spender，最终风险必须以当前链上 `allowance(owner, spender)` 为准。

## 先把项目边界说清楚

截至 2026-09-16（`feature/abi-contract-panel` / `23b6220`），这个项目应按下面三层事实来表达：

- **L1 稳定基线**：获取钱包当前非零余额 ERC20 Token，和配置的 known spender 组合，通过 viem `multicall({ allowFailure: true })` 查询当前 allowance，再按规则展示风险并支持连接所有者钱包逐条撤销。页面加载、切链和 watchlist 变化时默认只跑这一层。
- **已经提交的有界 L2**：用户在单个钱包卡片点击 `Historical discovery` 后，对配置上限内的当前持仓 Token 扫描明确披露的 Approval 日志区间；实现了固定 safe head、自适应分片、bounded retry/backoff、Token/并发/Spender/allowance batch 上限、history-only 鉴权、Supabase 跨实例限流接口和 complete/partial coverage。它没有跨请求 checkpoint，也不是从创世块开始的钱包级全历史索引。
- **L3、L4**：属于下一步生产化设计，目前没有在项目中完整落地。面试时要使用“我会怎么演进”，不要说成“我已经上线”。

一句话介绍当前项目：

> 当前版本默认用“非零持仓 Token × 已知 Spender”低成本确认真实 allowance，也提供用户显式触发的有界历史候选发现；钱包级全历史、持久化恢复和多链任务编排仍属于 L3/L4。

## 层级总览

```text
L4 任务编排与多链聚合
   jobId / 每链子任务 / 限流 / 重试 / 进度 / 部分成功 / 结果缓存
                              ↓
L3 钱包级历史索引
   不依赖当前持仓，发现钱包在所有 Token 上产生过的授权候选
   托管索引服务或已验证 Subgraph / 自建 Indexer + Postgres
                              ↓
L2 动态 Spender 发现
   当前持仓 Token → Approval 历史 → 候选 Spender → 当前 allowance
                              ↓
L1 当前稳定基线
   当前非零持仓 Token × known spender → multicall allowance
```

这四层不是四套互相替代的系统。L1 的 known spender 仍然可以作为低成本兜底；L2、L3 扩大候选覆盖；L4 负责把昂贵扫描变成可恢复、可观测的工程任务。

---

## L2：从当前持仓 Token 动态发现 Spender

### 解决什么问题

L1 只检查配置里的主流协议地址。如果用户曾授权给小众协议、旧版 Router 或钓鱼合约，白名单没有覆盖，就不会进入 allowance 查询候选集。

L2 的处理链路是：

```text
当前非零余额 Token
  → 按 Token 地址和 owner 过滤 Approval 日志
  → 得到历史 Spender 候选并去重
  → 与 known spender 合并
  → multicall 查询当前 allowance
  → 丢弃失败项和 allowance = 0 的项
  → 结合额度、资产价值和 Spender 信誉做风险解释
```

### 必须讲清楚的事件语义

ERC20 事件：

```solidity
event Approval(address indexed owner, address indexed spender, uint256 value);
```

- `topic0`：`0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925`
- `topic1`：owner
- `topic2`：spender
- `data`：该次事件声明的 value

使用 viem 的类型化事件过滤时，直接传 `args: { owner }` 即可，不需要业务代码手工补齐 topic。

历史事件不能直接代表当前授权，原因包括：

- 后续可能再次 `approve` 覆盖额度，或通过 `approve(spender, 0)` 撤销。
- `transferFrom` 可能消耗 allowance，但不能假设所有 Token 都会用统一事件行为反映变化。
- 标准 EIP-2612 `permit` 成功后应发出对应的 `Approval`；真正需要单独建模的是 Permit2 的独立合约和事件，以及非标准 Token。
- ERC721 也有同名 `Approval(address,address,uint256)` 事件，`topic0` 相同。L3 做全局日志扫描时必须结合合约标准、日志字段和接口探测区分 ERC20 与 NFT，不能只看 topic0。

因此可靠判断始终是：

> Event 用来找 `(token, spender)` 候选；风险确认重新调用 `allowance(owner, spender)`。

### 当前 L2 已经落地的 `eth_getLogs` 方案

不要承诺固定“每 10 万块一页”。RPC 是否超时取决于链、日志密度、响应体大小、套餐限制和节点负载，固定窗口没有通用安全值。

当前代码已经做到：

1. 先确定安全结束块，例如 `latest - confirmations`，避免把未稳定区块直接当最终结果。
2. 用一个保守的初始窗口扫描；连续成功时逐步放大窗口。
3. 遇到超时、结果过多或区块范围限制时缩小窗口，必要时二分重试。
4. 对 429 或临时错误使用指数退避和随机抖动，尊重 `Retry-After`，并限制并发。
5. 只在成功后推进本次请求的内存 cursor；最小窗口仍失败时保留已完成结果并返回 partial。
6. 扫描器内部限制保留的唯一 Spender 数；达到上限后继续扫描区块，但标记 `spendersTruncated`。
7. 对 Token 数、Token 并发和 allowance multicall batch 分别设上限，避免 provider burst 和单次无界请求。

下面这些是 L3 才补的持久化能力，当前不能说已经实现：

1. 日志成功落库后再推进持久化 checkpoint。
2. 以 `chainId + transactionHash + logIndex` 做唯一键/upsert，保证跨任务重试幂等。
3. 保存 `blockHash` 并从 checkpoint 前回扫确认区，处理链重组。
4. 主 RPC 长期失败时切换备用 RPC/索引源，同时共用去重与一致性规则。

关于起始区块，可以用钱包第一笔外发交易做 **EOA 的扫描优化提示**，但不能当正确性边界：历史状态查询可能需要 archive 能力，代付 `permit`、合约钱包和内部调用也可能早于 EOA nonce 的变化。找不到可靠起点时，应回退到 Token 部署块、受支持的数据源起点或可恢复的全范围任务。

### L2 的真实边界

- 它仍依赖“当前非零持仓 Token”作为入口，所以余额归零的 Token 不会被发现。
- 扫每个 Token 的历史日志可能形成 `Token 数 × 区块分片数` 的 RPC 成本。
- 当前请求结束后不会保存日志、候选或 cursor；下一次 history 会重新扫描配置区间。
- Unknown spender 只表示“身份未知”，不能直接等同于恶意。
- 不应宣称“能发现 95%+ 钓鱼授权”，除非有真实数据集、标注方法和评测结果。

因此 L2 适合做覆盖率和成本之间的中间层，而不是最终的全历史方案。

---

## L3：钱包级全历史候选索引

### 解决什么问题

如果用户卖掉或转走某个 Token，余额接口不会再返回它，但旧 allowance 可能仍然存在。当前余额为零时即时资产暴露较低，不过未来再次收到该 Token 时，旧 Spender 仍可能使用剩余额度，因此它属于潜在风险。

L3 不再先查持仓，而是直接回答：

> 这个 owner 在这条链上，曾经对哪些 Token、哪些 Spender 产生过授权候选？

### 方案 A：托管索引或已验证的 Subgraph

这是最快的 POC 路径，但表述要谨慎：

- The Graph 不是一个天然包含“所有链、所有 ERC20 Approval”的公共数据库；只有某个 Subgraph 主动索引的合约和事件才可查询。
- 旧的 Hosted Service URL 不能再写成默认可用方案。当前接入应在 Subgraph Studio / The Graph Network 中确认具体 Subgraph ID、链覆盖、同步高度、查询费用和 SLA，再通过 Gateway 查询。
- 如果没有满足覆盖范围的现成 Subgraph，需要自己部署映射，或选择支持钱包级 Approval 查询的托管索引供应商。
- API 返回的历史 value 仍只是候选状态，展示前要批量查询当前 allowance。

面试时可以这样说：

> POC 阶段我会优先评估托管索引服务或已经验证覆盖范围的 Subgraph，先换取交付速度；不会假设网上某个旧 URL 永久可用。上线前要验证同步高度、链覆盖、分页、费用、限流和故障降级。

### 方案 B：自建 Indexer + Postgres

长期需要数据控制、确定性覆盖或特殊链支持时，再自建索引。

```text
RPC / 自有节点
   → Indexer Worker（按链、按区块自适应扫描）
   → approval_events（不可变事件明细）
   → approval_candidates（owner-token-spender 候选）
   → allowance_snapshots（在指定 block 校验的当前状态）
   → Approvals API
```

建议至少保留三类数据：

1. `approval_events`
   - 唯一键：`chain_id, tx_hash, log_index`
   - 记录：`block_number, block_hash, owner, token, spender, event_value, token_standard`
2. `indexer_checkpoints`
   - 记录每条链已成功持久化的区块、hash、确认深度和任务版本
3. `allowance_snapshots`
   - 唯一键：`chain_id, owner, token, spender`
   - 记录：`allowance_raw, verified_block, verified_at, read_status`

不要直接把“最后一条 Approval 事件的 value”命名成当前授权快照。它最多是 `last_event_value`，真正的 `current_allowance` 必须来自链上读取，并带上校验区块和时间。

如果使用物化视图，还要考虑刷新策略、唯一索引和并发刷新；更直接的生产实现通常是在成功写入事件后幂等更新候选表，再由校验 Worker 更新 allowance snapshot。

### L3 还要覆盖的协议差异

- ERC20：最终调用 `allowance(owner, spender)`。
- Permit2：读取 Permit2 自己的 allowance/expiration/nonce 结构，不能把 Permit2 合约只当普通 Spender。
- ERC721：区分单 Token `getApproved(tokenId)` 与全局 `isApprovedForAll(owner, operator)`。
- ERC1155：主要检查 `isApprovedForAll(owner, operator)`。
- 非标准或恶意合约：读取失败要隔离并记录，不能让一个 Token 使整批任务失败。

---

## L4：多链任务编排、进度与风险聚合

### 为什么要异步化

全历史和多链扫描不适合塞在一次前台 HTTP 请求里。超时上限不是“Next.js Edge 固定 15 秒”：当前 Next.js 默认是 Node.js runtime，`maxDuration` 由部署平台决定。真正的问题是扫描耗时不可预测、RPC 限流、重试和链间部分失败。

因此 Route Handler 只负责鉴权、校验和创建任务：

```text
POST /api/scans
   → 创建 parent job
   → 按 chainId 创建 child jobs
   → 独立 Worker 消费
   → 分片扫描、落库、校验 allowance
   → 前端轮询或 SSE 获取进度和部分结果
```

### 任务模型

- 父任务：`owner + requestedChains + createdBy + status + progress`
- 子任务：`jobId + chainId + targetBlock + cursor + attempts + status + errorCode`
- 状态：`pending → running → succeeded / failed`，父任务允许 `partial_success`
- 幂等键：可基于 `owner + chainId + targetBlock + scanVersion`，避免用户重复点击制造相同任务
- 重试：只重试可恢复错误；参数错误、链不支持等永久错误直接失败
- 取消：任务需要取消标记，Worker 在分片边界安全退出
- 可观测性：记录分片耗时、RPC 错误率、重试次数、日志数量和每链延迟

BullMQ 需要 Redis 和一个长期运行的独立 Worker，不应假设它能直接常驻在 serverless Route Handler 中。若使用 Postgres 方案，应选真正支持抢占、重试和可见性超时的任务表/队列；`pg_cron` 更适合定时调度，本身不等同于完整的可靠队列。

前端第一版用轮询最简单；需要更即时的体验时再用 SSE。React Server Components 的流式渲染不能替代后台任务状态通道。

### 风险聚合不要只看额度

更可信的风险解释至少综合：

- 当前 allowance 是否非零、是否接近 `uint256.max`
- Token 当前余额与可估算的 USD 暴露
- Spender 是否已验证、协议标签和已知安全事件
- 合约是否可升级、权限和实现是否发生变化
- 授权距今时间、最近是否仍在使用
- 数据源与 allowance 校验是否新鲜

Unknown spender 应显示为“需要核验”，而不是直接判红。外部安全标签只能作为证据之一，还要保留来源、更新时间和置信度。

### 安全与滥用控制

- 任务和结果表必须有鉴权与 RLS，用户只能访问自己创建或有权查看的扫描。
- 对 owner、链数量和触发频率做限流，避免扫描接口被当成免费索引器。
- 服务端严格校验地址与 chainId，不接受用户传入任意 RPC URL。
- 日志中不要记录密钥或完整供应商凭据；外部 API 失败要结构化记录并降级。

当前 L2 已经把昂贵 history 路径设为登录后可用：本地管理员用单进程固定窗口限流；Supabase 用户通过 migration 中的 Postgres 原子 RPC 共享每分钟两次限额。RPC 失败会在 Alchemy 调用前 503 失败关闭。迁移文件已随 `23b6220` 提交，但当前环境没有 Supabase CLI/数据库连接，因此不能宣称已经在真实 Supabase 项目执行验证。

---

## 撤销授权：读取可以批量，写入不能想当然

当前项目的逐条撤销路径是：连接的地址必须等于被扫描 owner，然后由该钱包调用 Token 的 `approve(spender, 0)` 并等待回执。

不能直接说“用 Multicall3 一笔撤销多个 ERC20 授权”。对普通 EOA 来说，Multicall3 再去调用 Token 时，Token 看到的 `msg.sender` 是 Multicall3，不是用户 EOA，撤销的不是用户授权。

可选的批量路径是：

- 钱包支持 EIP-5792 `wallet_sendCalls`：一次向钱包请求多条调用；是否能原子地合成一笔交易取决于钱包能力。
- ERC-4337 智能账户：由账户自身执行批量调用。
- 普通 EOA：仍然逐笔交易，前端做队列、模拟、逐笔确认和失败隔离。

无论哪种方式，都要在正确 chain 上由正确 owner 签名，并在发送前模拟、估算 Gas、明确展示每个 Token 和 Spender。

---

## 一分钟面试回答

**面试官：如果让你升级现在的授权扫描，你会怎么做？**

我的思路不是一上来就自建一个全链索引器，而是分层演进。

稳定基线是拿钱包当前非零余额 Token，和配置的 known spender 组合，再用 multicall 查询真实 allowance。它速度快、成本可控，但会漏掉未知 Spender，也会漏掉余额已经归零的 Token。

第一步的有界 L2 已经在当前版本落地：用户显式触发后，对当前持仓 Token 按 owner 过滤一个明确的历史区间，用自适应分片和有界退避发现 Spender，再统一查询当前 allowance。这个模式有鉴权、限流和多层 cap，并把不完整范围返回 partial；它是 request-scoped 的，还没有持久化 checkpoint 和链重组恢复。

第二步解决零余额盲区。我会先评估有明确链覆盖和同步 SLA 的托管索引或 Subgraph；规模上来、需要数据控制时，再自建 Indexer，把事件明细、扫描 checkpoint 和当前 allowance 快照分开存。

第三步再做多链异步化。API 只创建 job，每条链作为独立子任务交给 Worker，前端轮询或用 SSE 展示部分进度。这样一条链失败不会拖垮全部结果，也能重试和断点恢复。

一句话总结就是：**历史事件负责发现线索，当前 allowance 负责确认风险；再用索引和任务队列把全历史、多链扫描做成可恢复系统。**

## 三个高频追问

### 追问一：RPC 限制查询范围或者超时，怎么处理？

当前 L2 先选固定安全结束块，用保守窗口开始；连续成功才放大，遇到超时或结果过多就缩小并重试同一 cursor。429 做有界指数退避和抖动，控制 Token 并发；最小窗口仍失败就返回已完成高度和 partial，不把失败藏成空结果。真正做到任务中断后恢复，要到 L3：每个分片成功落库后才推进 checkpoint，再用 `chainId + txHash + logIndex` 幂等去重。

### 追问二：为什么不能直接用最后一条 Approval 的 value？

因为事件是历史线索，不保证等于当前状态。用户可能后续覆盖或撤销额度，`transferFrom` 也可能消耗 allowance，不同 Token 的事件实现还不完全一致。所以我会先从日志得到 Token 和 Spender 候选，再重新读取当前 `allowance(owner, spender)`，最终页面只把这个最新链上读取结果当成当前风险。

### 追问三：任务重试和链重组怎么保证数据不乱？

重试靠唯一键 upsert 保证同一条日志不会重复；一致性靠保存 blockHash，并在 checkpoint 前保留一段确认回扫区。如果发现相同高度的 blockHash 变化，就删除受影响区间并重扫。对用户展示时还会带上 `verifiedBlock` 和 `verifiedAt`，让“这个结果验证到哪个区块”是可解释的。

---

## 面试中不要这样说

- 不说“当前项目已经支持全历史、多链实时索引”；只说已经实现有界、显式触发的当前持仓 Token 历史发现。
- 不说“固定每 10 万块分页就不会超时”。
- 不说“用交易次数二分一定能找到所有钱包授权的起点”。
- 不说“网上有一个 The Graph URL，直接接上就覆盖全主网”。
- 不说“permit 不会发 Approval”；标准 EIP-2612 要求发出对应事件。
- 不说“最后一条事件 value 就是当前 allowance”。
- 不说“Unknown spender 就是恶意合约”。
- 不说“Multicall3 可以替普通 EOA 一笔批量撤销授权”。
- 不说“pg_cron 就是一套可靠任务队列”。
- 不编造 95% 覆盖率、固定成本、固定开发周期或未经验证的真实攻击案例。

## 记忆句

> 大范围日志查询要做成自适应分片的可恢复任务；历史事件负责找线索，当前 allowance 才负责确认现状。

## 参考规范

- [EIP-20: Token Standard](https://eips.ethereum.org/EIPS/eip-20)
- [EIP-2612: Permit Extension for EIP-20 Signed Approvals](https://eips.ethereum.org/EIPS/eip-2612)
- [EIP-5792: Wallet Call API](https://eips.ethereum.org/EIPS/eip-5792)
- [The Graph: Querying from an Application](https://thegraph.com/docs/en/subgraphs/querying/from-an-application/)
