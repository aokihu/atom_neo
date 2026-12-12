# AI SDK 7.1 升级影响图

[返回评估报告](./atom_neo_2026-12-11_ai_sdk_7_plan.md) · [文件与验证步骤](./atom_neo_2026-12-11_ai_sdk_7_code_and_file.md)

## 谁调用 SDK，谁执行工具

实线表示当前调用或数据流，虚线表示建议增加的校验或观测。左侧生成阶段只向模型公开工具描述。右侧 Atom 按业务规则执行并投影结果，下一步重新发起模型调用。

```mermaid
flowchart TD
  Registry["内置工具与 MCP 工具"] --> Shapes["toSchemaOnlyTools<br/>按名称排序并移除 execute"]
  Registry --> Runtime["availableTools · 本地执行器"]
  Factory["createLanguageModel<br/>4 种 provider 协议"] --> Step
  Loop["runStreamLoop<br/>刷新 snapshot，检查预算和 TODO"] --> Step["runModelStep → streamText<br/>一次模型调用"]
  Shapes --> Step
  Step --> Parts["consumeModelStream<br/>正文、推理、工具调用、结束原因"]
  Parts -. "finish-step.performance" .-> Events["已有 model-step-ended 事件"]
  Parts --> Batch["runToolBatch<br/>先检查同批规则，再顺序执行"]
  Runtime --> Batch
  Batch --> Ledger["执行账本、结果、TODO 副作用"]
  Ledger --> Project["projectToolMessages<br/>assistant 调用与 tool 结果配对"]
  Project -. "投影测试" .-> Check["validateModelMessages"]
  Project --> Loop
  Parts --> Output["无工具时结束或按预算收尾<br/>发布 Transport.Delta"]
```

**读图要点。** `stream-run.ts` 准备 availableTools 和 modelTools；`stream-step.ts` 只拿后者调用 SDK；`tool-batch.ts` 再从前者取 execute。SDK 内部并发参数或工具执行耗时不能覆盖这段手工执行。Atom 的 reasoning 事件可在步骤中发出，正文要等过滤标记之后才进入 Transport.Delta。[工具集构造](../../src/packages/core/src/pipelines/conversation/elements/stream/stream-run.ts) · [工具执行](../../src/packages/core/src/pipelines/conversation/elements/stream/tool-batch.ts)

## 一次模型步骤的时间边界

```mermaid
sequenceDiagram
  participant A as Atom 手工循环
  participant D as StreamDeadline
  participant S as SDK 与模型
  participant C as Context 与事件
  A->>D: beforeCall 等待期间暂停总计时
  D-->>A: 等待结束，恢复剩余额度
  A->>S: streamText，传入组合后的 abortSignal
  Note over A,S: 拟在开流阶段使用 firstChunkMs
  S-->>A: reasoning、text 或 tool-call
  S-->>A: finish-step，携带 performance
  S-->>A: finish
  A->>S: 读取本次 usage，现有等待上限 30 秒
  A->>C: 上报 usage，依完成状态处理 snapshot
  A->>C: model-step-ended，可附首输出与步骤耗时
  A->>A: 批次执行或退出
```

时序按正常完成路径绘制。取消、SDK 报错或 usage 等待超时应分别走既有失败和清理路径；这些分支不能依赖一定收到 finish-step。用户看到的第一个正文事件、SDK 首个输出、任务总耗时各有不同的起点和终点。[模型步骤](../../src/packages/core/src/pipelines/conversation/elements/stream/stream-step.ts) · [步骤上报](../../src/packages/core/src/pipelines/conversation/elements/stream/stream-reporting.ts)

## 决策试验的切入点

```mermaid
flowchart LR
  P["Prediction / Post / Continuation<br/>按各自模式选择路径"] --> Choose["chooseDecision<br/>取消、限时、回退策略"]
  Health["Follow-up Evaluator · 窗口健康检查"] --> Choose
  Choose --> Native["callJev<br/>用户配置的完整 HTTP 端点"]
  Choose --> Sim["generateText + Output.object<br/>限定选项模拟"]
  Native --> Result["DecisionResult<br/>choices、probabilities、usage"]
  Sim --> Result
  Result --> Business["Topic 排序、质量判定、续写仲裁或预算检查"]
  Sample["同一批已标注的 Prediction 样本"] -.-> SDK["候选 experimental_decide<br/>仅在支持的 decisionModel 上试验"]
  SDK -. "选择、分布是否可用、耗时与费用" .-> Compare["与既有决策离线对照"]
  Result -.-> Compare
```

图中只画使用 chooseDecision 的路径。Prediction 及 Post 的 legacy Element、continuation 的 rules 模式仍各自可用。SDK 决策试验应保留每个问题到原选项的映射，分别评估缺失概率的适配器与能提供原生分布的模型。[现有分流与回退](../subsystems/jev-decisions.md) · [决策实现](../../src/packages/core/src/decision/choose.ts)
