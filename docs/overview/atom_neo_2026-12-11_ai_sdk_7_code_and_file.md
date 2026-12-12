# AI SDK 7.1 实施文件、示例与验证步骤

本文配合[升级评估](./atom_neo_2026-12-11_ai_sdk_7_plan.md)审阅。下列代码展示拟议改动的位置和参数。项目工作树本次只新增三份 Markdown，并在 [index.md](../index.md) 登记入口。

## 首批文件与职责

| 文件 | 拟议改动 | 应保留的行为 |
|---|---|---|
| [mcp-manager.ts](../../src/packages/core/src/tools/mcp-manager.ts) | 在 initMCPClients 中构造 stdio 实例，移除 transport 的 as any。建议同目录创建 mcp-manager.test.ts，用本地 fixture 验收完整生命周期 | 配置中的 cwd、env、args 透传；某个 server 离线时其余连接继续；连接与配置一一对应 |
| [根清单](../../package.json)、[Core 清单](../../src/packages/core/package.json)、[bun.lock](../../bun.lock) | 更新已有 SDK 包版本下限，统一两处 ai、deepseek、mcp 声明，重新解析同一锁文件 | 保持 workspace 依赖归属，保持 Node ESM 打包与按协议选择模型 |
| [tool-loop.test.ts](../../src/packages/core/src/pipelines/conversation/elements/tool-loop.test.ts) | 用 7.1.3 的校验器断言 projectToolMessages 产出，再补一组故意破坏配对的反例 | 覆盖单调用、合法同名批次、阻断、可选 reasoning；继续验证 ID、顺序和工具执行次数 |
| [stream-step.ts](../../src/packages/core/src/pipelines/conversation/elements/stream/stream-step.ts)、[types.ts](../../src/packages/core/src/pipelines/conversation/elements/stream/types.ts)、[stream-reporting.ts](../../src/packages/core/src/pipelines/conversation/elements/stream/stream-reporting.ts) | 在现有流消费分支读取 finish-step 的性能，随现有步骤结束事件上报。渐进收窄 chunk 类型 | finish 原因、reasoning offset、完成标记、usage 计时、取消与 snapshot 提交顺序 |
| [stream-step.test.ts](../../src/packages/core/src/pipelines/conversation/elements/stream/stream-step.test.ts)、[行为测试](../../src/packages/core/src/pipelines/conversation/elements/stream-characterization.test.ts) | 增加真实 v7 reasoning-delta.text、finish-step.performance、失败后无 performance 的样例；兼容现有 legacy fixture | 同一步有 finish-step 和 finish 也只上报一条 model-step-ended |

### MCP stdio 配置

在现有 for 循环的 try 块中使用下面的分支。传输类来自 MCP 包自己的子路径，当前和候选版本均提供。固定 fixture 在启动后应完成协议握手、tools/list、一次 tools/call 并能退出；用退出码判断子进程启动不足以证明 MCP 握手成功。[SDK MCP 文档](https://ai-sdk.dev/docs/ai-sdk-core/mcp-tools)

```ts
import { StdioMCPTransport } from "@ai-sdk/mcp/mcp-stdio";

const transport = cfg.transport.type === "stdio"
  ? new StdioMCPTransport(cfg.transport)
  : cfg.transport;
const client = await createMCPClient({ transport });
```

### 工具消息配对

以下示例可放进现有成功批次测试，calls 和 records 取该测试夹具。应同时核对完整输出与原始调用 ID，尤其是被 select/filter 丢掉的一整对。恢复被中断的会话时，如果业务允许最后一条调用尚未取得结果，应按该状态单独设定 allowTrailingPendingToolCalls。[7.1.3 版本源码](https://github.com/vercel/ai/blob/ai%407.1.3/packages/ai/src/messages/validate-model-messages.ts)

```ts
import { validateModelMessages } from "ai";

expect(calls.every(call => records.has(call.toolCallId))).toBe(true);
const projected = projectToolMessages(calls, records);
const result = validateModelMessages({
  messages: [{ role: "user", content: "检查工具结果" }, ...projected],
  allowSystemMessages: false,
  allowTrailingPendingToolCalls: false,
});
expect(result.issues).toEqual([]);
```

反例应包含孤立结果、重复 toolCallId 和缺失一个结果。用 previousMessages 校验一次历史改写，可检测把原先待处理调用改成另一条调用的情况。第一批只把它用在测试，避免在每轮流式处理时反复遍历长历史。

### 步骤时间与 token 统计

项目已经在一次消费循环中读取所有 SDK part。建议从同一循环取指标，复用已有的步骤结束事件，避免开启第二个消费者。下面的局部片段中，chunk 由 streamResult.stream 推断类型；将 timing 随本步结果传到现有 reportModelStepEnded，仅在成功取得数据时添加字段。

```ts
let timing: { firstOutputMs?: number; modelStepMs: number } | undefined;
for await (const chunk of streamResult.stream) {
  if (chunk.type === "finish-step") {
    timing = {
      firstOutputMs: chunk.performance.timeToFirstOutputMs,
      modelStepMs: chunk.performance.stepTimeMs,
    };
  }
  // 继续走原有分类与上报分支。
}
```

如果后续需要跨 Prediction、主对话、Post 和压缩统计成本，可试用 tokenUsage().record，限定每个实际模型请求只记一次。原生 Jev 的 HTTP 调用仍由现有 DecisionUsage 提供数据。保留“最后一步上下文大小”和“累计消耗”两个读数，以及 cacheReadTokens 为 null 的缺失状态。模型调用缺失 usage 时单独记录缺失原因；总账里的 0 不能当作供应商明确返回的 0。[当前用量口径](../../src/packages/core/src/pipelines/conversation/elements/stream/stream-model-input.ts) · [7.1.3 版本源码](https://github.com/vercel/ai/blob/ai%407.1.3/packages/ai/src/messages/token-usage.ts)

## 后续改动的最小范围

| 条件 | 优先复用 | 需要证明的行为 |
|---|---|---|
| 模拟首内容超时 | runModelStep 中的 streamText 传 timeout.firstChunkMs，沿用 StreamDeadline 和现有取消信号 | beforeCall 限流时不计入首内容超时；开流后长期无内容可退出；完成、取消和错误各只有一个终态 |
| 试验 legacy Post 的结构化输出 | [analyze-result.ts](../../src/packages/core/src/pipelines/post-conversation/elements/analyze-result.ts)、[现有文本调用](../../src/packages/core/src/pipelines/shared/llm.ts)、[Prediction 示例](../../src/packages/core/src/pipelines/prediction/elements/predict-intent.ts) | 输出按三个合法 status 校验，缺 reason 或 fingerprint 时与原业务兼容；供应商拒绝 schema、JSON 无效或用户取消时可预测；核对 confirmed 的下游用途 |
| 接入 SDK 决策模型 | [choose.ts](../../src/packages/core/src/decision/choose.ts)、[jev-client.ts](../../src/packages/core/src/decision/jev-client.ts) | 自定义完整端点仍可用；原生概率、缺失概率与模拟分布可区分；用户取消不得触发回退，超时与模型错误遵从当前 fallbackOnError |
| 试验工具搜索 | [stream-run.ts](../../src/packages/core/src/pipelines/conversation/elements/stream/stream-run.ts)、[stream-loop.ts](../../src/packages/core/src/pipelines/conversation/elements/stream/stream-loop.ts)、[治理包装](../../src/packages/core/src/pipelines/conversation/elements/stream/tool-runtime-mcp.ts) | 按步核对真实送出的工具定义及 hash；发现后下一步可调用；强制文本步骤不会暴露工具；账本只计真实执行 |

## 复核方式

**本次对照。** 从同一工作树复制受版本管理的源码与锁文件到临时目录，仅在副本的两个清单固定[版本表](./atom_neo_2026-12-11_ai_sdk_7_plan.md#版本与兼容性)所列六包，再执行 `bun install --ignore-scripts`。当前树和副本都执行下列两项类型检查和同一组测试。候选另执行 `bun run smoke:node`。测试使用本地 fixture、模拟 fetch 或回环 HTTP 服务。

```sh
bun run typecheck:node
bun run typecheck
bun test \
  src/packages/core/src/decision/jev-client.test.ts \
  src/packages/core/src/decision/choose.test.ts \
  src/packages/core/src/pipelines/shared/model-provider.test.ts \
  src/packages/core/src/pipelines/conversation/elements/tool-loop.test.ts \
  src/packages/core/src/pipelines/conversation/elements/stream-llm.test.ts \
  src/packages/core/src/pipelines/conversation/elements/stream/stream-step.test.ts \
  src/packages/core/src/pipelines/conversation/elements/stream/tool-runtime.test.ts \
  src/packages/core/src/pipelines/conversation/elements/stream-characterization.test.ts \
  src/packages/core/src/pipelines/conversation/elements/stream-cache.test.ts
bun run smoke:node
```

| 检查 | 当前 7.0.169 | 候选 7.1.4 | 解释 |
|---|---|---|---|
| 上列 9 个文件 | 65 通过，0 失败 | 65 通过，0 失败 | 涉及工具执行顺序、缓存、历史推理、Jev、模型工厂与取消。模拟响应不能衡量线上模型质量 |
| 类型检查 | Node + 6 个 workspace 通过 | 同左 | 可覆盖正常 TS 入口；as any 的 transport 仍须在运行时验证 |
| Node 冒烟 | 本次未在当前树重复 | 项目脚本 8 个阶段通过 | 模拟模型经任务提交、WS 事件、答复持久化到正常退出；含 11 个对话检查 |
| stdio 初始化 | 拒绝传输配置，连接数 0 | 相同 | 单独通过 initMCPClients 传入项目 schema 允许的 stdio 对象，定位在 SDK transport 构造阶段 |

**发布前补验。** 冻结安装后跑全仓 `bun test` 和 Node 冒烟。用项目实际启用的模型抽验流式正文、历史 reasoning、tool-call/result、结构化输出、用户取消；对不同协议记录成功或明确的不支持结果。已有真实会话用副本做恢复检查，核对最终文本、TODO、可见消息顺序及 usage；无真实端点验收记录的协议单列。候选版本测试未测出任何线上成本或延迟数据。
