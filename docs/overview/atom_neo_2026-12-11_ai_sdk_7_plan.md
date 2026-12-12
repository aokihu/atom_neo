# AI SDK 7 更新与 Atom Neo 升级评估

2026-12-11 · 面向 Core、工具和运行时维护者 · 项目 1.25.1，按本地工作树（HEAD `716c49d`）评估。状态为**待确认的实施建议**。配套文档含[文件、示例与验证步骤](./atom_neo_2026-12-11_ai_sdk_7_code_and_file.md)和[调用关系与时序图](./atom_neo_2026-12-11_ai_sdk_7_graph.md)。

## 建议与依据

**建议将 AI SDK 从 7.0.169 升到 7.1.4，保留 Atom 的手工工具循环。** 临时副本仅调整依赖就通过了 65 个针对性测试、两套类型检查及 Node 冒烟测试。第一批值得落地的改进有三项：修复当前已失效的 MCP stdio 连接、用 SDK 校验手工生成的工具消息、将模型首个输出耗时接入现有步骤日志。三项都能单独交付，不需要改 TUI、Gateway 协议或会话存储格式。[7.1.4 发布记录](https://github.com/vercel/ai/releases/tag/ai%407.1.4)

有两个容易影响排期的事实。一是项目已完成主要 v7 API 适配，批量执行 v6 codemod 收益很小。二是官方把一批 7.0 后期补丁陆续提供的能力汇总为 7.1 发布，包括首内容超时和类型化决策。本地 7.0.169 已能导入 `experimental_decide`、`toolSearch`、`experimental_streamTextLowMemory`、`experimental_createSteering`，类型也已经包含 `timeout.firstChunkMs` 和 `streamRetries`。相对本项目，7.1.3 新增的消息校验和用量工具是更明确的版本增量。[7.1 公告](https://vercel.com/blog/ai-sdk-7-1) · [7.1.3 变更清单](https://github.com/vercel/ai/releases/tag/ai%407.1.3)

## 版本与兼容性

候选取 2026-12-11 查询 npm 时已发布的稳定版本。根包将部分依赖列在 devDependencies，Core 在自己的 dependencies 中声明运行依赖。表中“当前”取实际锁文件，脱离锁文件单看 `^` 范围会高估已启用的版本。[根清单](../../package.json) · [Core 清单](../../src/packages/core/package.json) · [bun.lock](../../bun.lock) · [npm 目标版本元数据](https://registry.npmjs.org/ai/7.1.4)

| 包 | 根声明 / Core 声明 | 当前锁定 | 验证候选 |
|---|---|---:|---:|
| ai | ^7.0.169 / ^7.0.79 | 7.0.169 | **7.1.4** |
| @ai-sdk/deepseek | ^3.0.84 / ^3.0.32 | 3.0.84 | 3.0.97 |
| @ai-sdk/mcp | ^2.0.96 / ^2.0.37 | 2.0.96 | 2.0.114 |
| @ai-sdk/openai | — / ^4.0.114 | 4.0.114 | 4.0.133 |
| @ai-sdk/anthropic | — / ^4.0.102 | 4.0.102 | 4.0.119 |
| @ai-sdk/openai-compatible | — / ^3.0.90 | 3.0.90 | 3.0.104 |

候选锁文件将共享协议包 `@ai-sdk/provider` 从 4.0.37 升至 4.0.40、`provider-utils` 从 5.0.79 升至 5.0.91。应按已测组合更新两个清单中重复声明的下限，并提交同一份锁文件。各 provider 独立编号。项目使用 ESM，要求 Node ≥26、Bun ≥1.4；v7 的 Node ≥22、ESM 条件已经满足。Node 发布物由 Bun 打包，验收应覆盖真正的 Node 产物。[开发环境与发行检查](./development-setup.md) · [v7 迁移指南](https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0)

## 7.0 与 7.1 的变化如何影响项目

官方入口介绍 Core、UI 等产品边界。7.0 于 6 月 25 日发布，7.1 于 12 月 3 日发布。维护节奏调整为每年六月一个主版本，通常按月发布次版本，一月除外。审查后续更新时，建议先对照锁版本和包内 changelog，再决定哪些功能需要修改业务代码。[官方入口](https://ai-sdk.dev/docs/introduction) · [7.0 发布说明](https://vercel.com/changelog/ai-sdk-7) · [7.1 发布说明](https://vercel.com/blog/ai-sdk-7-1)

| 更新 | Atom 中的落点与取舍 |
|---|---|
| **7.0 调用与结果语义**：统一 instructions、stream、finalStep，usage 跨 SDK 步骤聚合 | 主循环已用 instructions 和 result.stream。一次 runModelStep 发起一次单步 streamText，再由 Atom 汇总各次 usage，当前逻辑自洽。若把多步交回 SDK，必须重新定义最后一步、累计费用、上下文窗口三者的口径。 |
| **7.0 推理与上下文**：统一 reasoning、按运行传 runtimeContext、按工具传 toolsContext | Atom 已按协议组装模型及 providerOptions。DeepSeek 的 adaptive 当前发 enabled；Anthropic 启用时发 2048 token 预算；OpenAI/兼容协议默认不附加，显式 options 优先。保留已有配置；新增推理档位前用请求体测试逐模型核对。手工执行工具时，SDK 的 toolsContext 不会自动到达执行器。 |
| **7.0 执行与观测**：工具审批、超时、步骤性能、生命周期事件、独立 OTel 集成 | 可从 finish-step.performance 读取模型首输出和步骤时长，写入现有 Bus。Atom 的 beforeCall 限流等待与总时限有自己的语义，推荐加窄范围的首内容超时。审批和遥测导出都需要明确消费方后再接入。 |
| **7.0 其他能力**：WorkflowAgent、外部 harness、远端文件和技能、MCP Apps、终端 UI、媒体生成与实时通信 | 当前产品已有 TaskEngine、会话归档、本地 Skill、OpenTUI 和平台网关。持久化工作流只在提出“进程退出后恢复在途步骤”的需求时单独设计，尤其要定义写工具的重放。远端文件、技能和图形 MCP App 暂无当前交付场景。 |
| **7.1 流式控制**：首内容超时、步骤失败回调、流中重试、低内存流、每步采样参数和工具并发限制 | 对主链有用的是观测和首内容超时。流中重试会留下已发出的片段。低内存模式可省 SDK 重放缓冲，但 Atom 仍持有完整正文和推理。toolCallConcurrency 只约束 SDK 执行的工具，当前批次由 Atom 顺序执行。 |
| **7.1 决策、工具发现与 code mode** | experimental_decide 适合和已有 Jev 在相同样本上对照。toolSearch 适合工具定义已显著占用输入预算的会话。code mode 可把多工具编排交给模型代码，但会改变逐工具证据、批次校验和副作用记录，收益尚需独立用例。 |
| **7.1 交互与离线工作**：steering、WebSocketChatTransport、批处理、音视频流、新 harness、持久化追踪 | steering 在 SDK 步边界注入；Atom 每步另起一次 SDK 调用。TUI 用 Atom 的任务提交与 WS 事件，还消费 TODO、预算和 MCP 状态。直接替换 transport 会丢失协议含义。批量 API 可用于未来离线评估；当前实时对话仍需即时结果。 |
| **7.1.3–7.1.4 补丁**：消息变换校验、完整交换分组、工具结果映射、摘要标记、跨调用 tokenUsage，修正 customProvider 查找 | 优先在测试中用 validateModelMessages 审核工具消息配对。压缩与归档有自己的领域模型，可在送往 SDK 的 ModelMessage[] 上评估分组、裁剪；历史库继续由 Session 管理。当前模型走显式工厂，customProvider 修正对主链影响小。 |

版本细节及语义可按主题查阅。[迁移语义](https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0) · [7.1 流式和 Agent 控制](https://vercel.com/blog/ai-sdk-7-1) · [消息处理补丁](https://github.com/vercel/ai/releases/tag/ai%407.1.3)

### Provider 补丁也会改变可观察结果

- **兼容协议的缓存统计。** openai-compatible 3.0.100 开始把上游 cache_write_tokens 单列，并从 noCache 中扣除。相同响应在两版中可能出现“未缓存输入下降”，不能直接解读为请求更省。建议为同一份含读、写、未缓存及缺省字段的响应做对照，沿用 Atom 的“缺失为 null、实际零为 0”。[变更记录](https://github.com/vercel/ai/releases/tag/%40ai-sdk%2Fopenai-compatible%403.0.100)
- **Anthropic 的推理和缓存。** 4.0.113 按部分模型能力调整预算式 thinking，4.0.117 修正每次迭代的 cache-write 用量。现有工厂测试主要验证配置映射，应补一条实际发出的请求和一条模拟流响应，防止“工厂参数正确”掩盖适配器的转换。[模型能力修订](https://github.com/vercel/ai/releases/tag/%40ai-sdk%2Fanthropic%404.0.113) · [缓存修复](https://raw.githubusercontent.com/vercel/ai/ai%407.1.4/packages/anthropic/CHANGELOG.md)
- **MCP 取消与进度。** 2.0.114 增加通知、请求取消和带进度的超时控制。项目已向手工 executor 传 abortSignal，先用本地 MCP 服务验证长工具取消、关闭与晚到结果，再考虑将进度显示给用户。升级本身不会修复下文的 stdio 配置问题。[MCP 2.0.114](https://github.com/vercel/ai/releases/tag/%40ai-sdk%2Fmcp%402.0.114)

## 改进方案与优先级

### P0 · 修通已经声明支持的 MCP stdio

配置层接受 command、args、env、cwd，但 initMCPClients 把配置对象经 as any 原样传给 createMCPClient。SDK 自动构造 HTTP/SSE transport；stdio 要求传入实现 start、send、close 的实例。最小本地初始化在当前和候选组合都返回 0 个客户端，日志都报 unsupported/invalid transport。在这个入口，失败发生在子进程握手前。这也解释了为什么工具治理测试通过而用户仍可能看不到本地 MCP 工具。[配置定义](../../src/packages/shared/src/config/schema.ts) · [初始化与错误处理](../../src/packages/core/src/tools/mcp-manager.ts)

建议先在当前版本单独修复 stdio 分支并去掉类型断言，再升依赖。使用本地固定响应的 stdio 服务验收初始化、列举、一次工具调用及关闭；同时测一个服务失败时，其他服务及工具归属仍然正确。HTTP/SSE 保留原有配置路径，避免扩大影响。

### P1 · 把 7.1.3 消息校验用在手工投影边界

projectToolMessages 将调用与记录配成 assistant/tool 两条消息；若记录缺失，会过滤该调用。SDK 可检查孤立结果、重复 ID、名称不匹配、缺失结果。建议在现有测试中先断言“每个应投影的调用都有记录”，再用 validateModelMessages 校验拼接后的模型输入。前一个断言很重要：成对丢掉的调用和结果，单看最终消息数组仍可能合法。成功、治理阻断和 TODO 交接都要覆盖。对持久化的旧会话，验证其经现有投影生成的模型输入，不改磁盘格式。[工具投影](../../src/packages/core/src/pipelines/conversation/elements/tool-loop.ts) · [会话与恢复](../core/session.md)

### P1 · 先量首输出，再决定超时和重试

consumeStreamChunk 当前将 finish-step / finish 都压成结束原因，舍弃了前者的 performance。建议只从 finish-step 读取 timeToFirstOutputMs、stepTimeMs，附到现有 model-step-ended；错误步骤允许字段缺失。SDK 的首输出可包含 reasoning 或工具输入。用户端的可见正文由 Atom 在步骤结束后过滤并发出；若关心“屏幕多久开始出字”，须另测首个 Transport.Delta。[流读取](../../src/packages/core/src/pipelines/conversation/elements/stream/stream-step.ts) · [输出发布](../../src/packages/core/src/pipelines/conversation/elements/stream/stream-loop.ts)

按模型和 thinking 档收集耗时分布，再为明显卡住的流试用 timeout.firstChunkMs。保留当前 5/10/15/30 分钟难度预算、beforeCall 暂停计时、用户取消及 30 秒 usage 等待。用模拟流覆盖只发元数据、先 reasoning、只发工具调用、用户主动取消四种情况。避免 SDK 与 Atom 各报一次失败或重复提交 snapshot receipt。暂缓自动流中重试：SDK 无法收回已发片段，本项目累计 step.text、reasoning、calls，并把推理实时广播；重试需先证明最终消息、offset 和工具副作用一致。[流重试说明](https://ai-sdk.dev/docs/ai-sdk-core/error-handling#retrying-provider-errors-after-streaming-starts)

### P2 · 分开改进 Post 判定与 Jev 判定

**近期可做的是 legacy Post 的输出校验。** Prediction 已经使用 Output.object 加 Zod；legacy Post 仍由 callLLM 返回字符串，再用正则取 JSON。可用同一结构化输出模式表达 status、reason、fingerprint，同时保留既有 FALLBACK_ANALYSIS 与 confirmed 语义。先在默认 provider 以及一个自定义兼容端点对照；DeepSeek 测试中 SDK 提示 JSON Schema 使用兼容模式，仍须观察无效输出与回退率。保留普通文本 callLLM 给摘要等调用方。[Prediction](../../src/packages/core/src/pipelines/prediction/elements/predict-intent.ts) · [legacy Post](../../src/packages/core/src/pipelines/post-conversation/elements/analyze-result.ts)

**Jev 的替换成本主要在答案含义。** chooseDecision 支持用户配置的完整 HTTP 端点、取消、限时与特定条件回退；原生 Jev 的概率分布参与 Topic 排序。现有 LLM 模拟则为所选项构造 1/0。SDK 的原生 decision model 与语言模型适配器返回的数据不同，后者可省略 choice/score 概率；现有 Jev 的 noul 字段与 SDK boolean 答案也需明确转换。建议只用已标注的 Prediction 样本试验，比较合法选项率、Topic 排序、耗时及每次判定成本。维持原端点、自定义模型和回退语义，直到这些指标达到现有基线，再考虑 Post 与 continuation。模拟分布的 1/0 只表示被选中与否，用它计算置信度会高估判断质量。[现有决策契约](../subsystems/jev-decisions.md) · [SDK Decisions](https://ai-sdk.dev/docs/ai-sdk-core/decisions)

### P2 · 让工具发现和低内存流由数据决定

工具定义按名称排序后发送，已有 toolDefinitionsHash、staticPrefixHash、cacheReadTokens 等观测。先按当前 MCP 工具集测量“工具定义字节、请求输入 token、缓存读量、完成任务所需步数”。仅在大工具集明显挤占上下文时，对低频且只读的 MCP 工具试验延迟加载。由于每个 Atom 步骤都会新建 streamText，且 toSchemaOnlyTools 会移除 execute，需要显式让发现结果进入下一步可见工具集；常用控制工具继续可见，并保留批次和账本规则。[工具定义与执行](../../src/packages/core/src/pipelines/conversation/elements/stream/stream-run.ts) · [Tool Search](https://ai-sdk.dev/docs/ai-sdk-core/tool-search)

长回复的内存占用也应先测。用同一个确定性长流比较进程峰值 RSS、正文与推理长度、usage 是否可读和归档内容，重复运行。若瓶颈在 Atom 持有的 fullText / reasoningText，切换低内存流节省的只是 SDK 自身缓冲。在拿到数据前，成本、速度、内存收益都列为待验证。[低内存流](https://ai-sdk.dev/docs/reference/ai-sdk-core/stream-text-low-memory)

## 交付顺序、验收与回退

| 阶段 | 独立交付 | 完成条件 | 回退方式 |
|---|---|---|---|
| 1 · 当前版本修复 | MCP stdio 适配与回归用例 | 本地子进程能完成列举、调用、关闭；原 HTTP/SSE 和失败隔离通过 | 单独撤回适配变更，保留回归用例说明 |
| 2 · 升依赖 | 两个清单与 bun.lock；复跑阶段 1 | 冻结安装、全量测试、两套类型检查、Node smoke 全绿；四协议请求契约通过；真实目标模型作最小抽验 | 一并恢复两个清单与锁文件，冻结安装并重新构建发布物 |
| 3 · 先校验和观测 | 工具投影测试、可选性能字段，分别交付 | 正反例均能区分；旧客户端仍消费原事件；缓存未知值、窗口用量、累计用量口径一致 | 校验先限于测试；性能字段可单独撤回 |
| 4 · 有数据再启用 | 首内容超时、legacy Post、typed decisions、工具发现、低内存流，各自试验 | 同一批样本对照质量、延迟、成本及副作用；对真实旧会话的恢复和取消通过 | 按项恢复原有调用路径，实验不写入新的持久化格式 |

**首批审批范围建议为阶段 1–3。** 手工循环承担同批校验、顺序副作用、TODO 交接、预算和 snapshot 生命周期。若未来考虑 ToolLoopAgent 或 WorkflowAgent，需要先列出这些职责如何逐项承接；本次没有发现必须更换循环才能获得的收益。[当前对话管线](../pipelines/conversation.md)

## 已验证与尚待验证

在 Bun 1.4.2、Node 26.14.0 上，以相同业务源码分别运行当前锁版本和临时副本的六包候选组合。**两组均为 65/65 个针对性测试通过**（9 个文件），Node 类型检查和全部六个 workspace 类型检查通过。候选组合另通过项目原生 `smoke:node` 全部 8 个阶段，包括 Node 打包、TUI 渲染、发行产物和本地模拟模型完整对话；对话子项 11/11 通过。stdio 失败由另一次独立初始化检查发现。复核入口及测试清单见[验证步骤](./atom_neo_2026-12-11_ai_sdk_7_code_and_file.md#复核方式)。

上述结果支持安排受控升级。此次未运行全仓测试、真实模型对话、真实 MCP 服务长期连接或线上性能对照，因此不能据此承诺生产通过率、延迟或费用收益。工作区交付的是评估文档，正式实施待确认。
