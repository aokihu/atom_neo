# TUI Interface

> Atom Neo 的 OpenTUI 界面规范。视觉语言参考 eDEX-UI，但所有结构必须能够由终端字符网格稳定渲染。

> v1.20.0：工具调用支持单行参数摘要、低对比度背景提示和点击展开。

> v1.21.2：收紧 User 正文、分隔线与 Assistant 标题之间的空行。

> v1.24.1：S12 结构重构，面板/输入/Modal/Wizard 拆分为组合组件与纯逻辑；视觉与交互不变。

> v1.25.0：新增 TUI 焦点管理（终端激活回到输入框、Modal 打开接管焦点、关闭恢复并把后台快捷键隔离），OpenTUI 升级到 0.8.4。
>
> v1.25.1：Home 和 Session 的 Gateway/Core 状态使用共享页头，在大小窗口中保持同一位置。

## 1. 设计目标

定时任务栏显示当前 Core 的全部时间任务（跨 session），使用 /api/schedules 每 2 秒读取真实摘要：总数、启用数、名称、session/global 范围、等待/完成/过期/停用状态、下次执行时间。栏位位于右侧 Telemetry 栏，随右侧栏显示；内容可滚动，无任务显示空态，断连显示不可用，不保留看似实时的旧数据。独立 attach 与默认 TUI 行为一致，不显示任务 prompt。

定时任务 widget 位于右侧 Telemetry 栏的 CONTEXT 下方，复用其他模块的标题颜色、背景、对齐与间距，不添加独立背景或边框。左侧 SCHEDULES，右侧任务总数；下方保留 3 行内容空间，零任务只显示 EMPTY。中间区域只保留对话和输入。Compact 模式随右侧栏一起隐藏，不移回对话区。

- Conversation 始终是唯一的高对比主区域，视觉装饰不能挤压消息阅读空间。
- 使用等宽文字、字符单元背景色、细 Box Drawing 边框、Block Gauge 和 Braille/Sparkline 字符表达状态。
- 不使用渐变、阴影、透明层、图像、复杂曲线、微型字体或仅支持鼠标的交互。
- 所有指标来自当前 Session 的真实 Store 状态，不为了填满面板制造数据。
- 虚拟键盘不属于 Atom Neo；底部空间保留给消息输入和状态提示。

## 2. 视觉层级

左右侧栏内部模块统一无边框，使用相同的左右 1 列内边距和模块间 1 行留白。左侧 SESSION、PIPELINE、DECISION、STREAM、STATS 不增加左侧装饰线，仅保留侧栏与对话区之间的外侧分隔线。

所有 widget 的 EMPTY 使用统一空状态组件，文字颜色为当前主题 muted 文字与侧栏背景的 60% / 40% 混合，比模块标题更低对比度。覆盖 SCHEDULES、MCP、TODO 与 Runtime QUEUE；正常数据及错误状态保持原样。

1. 当前 Conversation、Tool execution 和 Command input。
2. 当前 Assistant response 与本轮历史消息。
3. 需要关注的 Runtime / Context / Tool / TODO 状态。
4. Uptime、累计数量和离线 Server 等被动信息。

Wide 模式使用背景 Block 和暗色空列形成区域分割，不使用贯穿全屏的高亮线框。
Runtime 与 Telemetry 的正文亮度约为 Conversation 的 `45% - 55%`；只有当前运行阶段、
Context 阈值、Tool error 和未完成 TODO 使用语义色。侧栏内部模块不使用边框；Tool execution
可使用一个字符单元宽的细边框。

## 3. 响应式布局

| 终端宽度 | 布局 | 内容 |
|---------|------|------|
| `>= 150` columns | Wide | Runtime + Conversation + Telemetry |
| `100 - 149` columns | Medium | Conversation + Telemetry |
| `< 100` columns | Compact | Conversation only |

```text
Wide
 ATOM NEO   CORE ONLINE   MODEL   THINKING                         VERSION

│ runtime       ▏  CONVERSATION                                    context
│ pipeline      ▏  user / assistant                                tools
│ activity      ▏  │ tool execution                                MCP
│ stats         ▏  │ command input                                 TODO / network

 ready                         shortcuts
```

侧栏是增强信息，不是主流程依赖。宽度不足时按 Runtime、Telemetry 的顺序隐藏，不能通过压缩字体或截断 Conversation 保留侧栏。

## 4. 面板职责

### Runtime

- `SESSION`：由 `busy` 显示 `ACTIVE` 或 `IDLE`。
- `UPTIME`：TUI 本地运行时长。
- `PIPELINE`：根据 preparing、Tool execution、Assistant streaming 推导当前可见阶段。
- `DECISION`：显示当前用户回合的 Prediction 与 Post-Conversation 判定。每项显示实际执行来源 `JEV` 或 `LLM`，以及 `RUN`、`OK`、`ERR` 状态；成功后分别显示 intent / modelProfile / topic 和分析状态。尚无事件时显示空状态。新用户回合清空旧结果，按 rootTaskId 忽略上一回合迟到事件。只显示预定字段，topic 在侧栏宽度内截断；不显示提示词、概率、密钥或错误原文。随 Runtime 侧栏一同在窄布局隐藏；重新连接后等待新事件，不回放历史判定。
- `STREAM`：统计 TUI 实际收到的 Reason / Text Delta 批次。最近 8 批按当前窗口
  最大估算 Token 数归一化为 8 级柱高；累计值使用 `≈` 标记，不能冒充 Provider
  最终返回的精确 Token usage。
- `STATS`：当前界面中真实存在的 Message、Tool success、Tool failure 数量。

### Conversation

- User 与 Assistant 消息显示角色和时间。
- User 正文下一行直接显示底部分隔线，分隔线下一行直接显示 Assistant 标题；这一边界不叠加 User 底部内/外边距或 Assistant 顶部内边距。消息正文中的换行保持原样。
- Reasoning 默认折叠，键盘操作优先；鼠标只作为可选增强。
- Tool Group 执行中默认折叠为一行：`▸ Tool: shell sleep 45`。整行使用当前主题的
  popup 背景色和左右各 1 列内边距，形成低对比度的可点击区域；不增加外框或高度。
  箭头和工具名使用主题强调色，`Tool:` 与参数摘要使用 secondary 文字色。
  优先显示最近开始且仍在 preparing / executing 的工具；调用间隙保留最后一个工具名，
  下一次调用在原位置更新。参数优先显示 command、filepath、url、query、pattern、path
  中的字符串主参数，其他输入复用 JSON 摘要；多行空白合并，超长内容保持单行截断。
- 点击工具行任意位置原位展开现有 `TOOLS EXECUTION` 列表，箭头改为 `▾`；
  保留低亮度背景 Block、单字符细边框和 `状态 / 名称 / 摘要` 行；再次点击收起。
  展开状态不被后续工具事件重置。工具行可获得焦点，Enter / Space 同样切换展开状态。
- Tool Group 完成后移除执行 Block，并聚合到同一 User Turn 最后一个可用的
  Thought 行：`THOUGHT 5s │ TOOLS 5/5 ▼`。点击 Tool 摘要或在其获得
  焦点后按 Enter，打开 Modal 查看每个 Tool 的状态、输入与结果摘要。
- 输入框高度为 3 行字符；命令菜单继续覆盖在输入框上方。

### Telemetry

- `ROUNDS` 位于 CONTEXT 与 SCHEDULES 之间。标题右侧显示当前目标累计已用轮次 / 获准总额度，下方复用 Context 条形样式，第三行 `WINDOW` 显示局部已用轮次 / 局部限额。条形表示消耗而非任务完成度；达到 80% 显示警示色。健康检查显示 CHECKING；暂停显示 PAUSED 与简短原因，全局额度耗尽提示输入“继续”。无预算显示 EMPTY，断连显示 OFFLINE。
- 目标通过 Post 完成检查且没有未完成 TODO、暂停或待执行请求时，持久化完成标记。ROUNDS 与 WINDOW 的已用次数归零显示，指示条清空；实际累计次数保留在预算记录和日志中。暂停、检查失败、待用户输入及仅 TODO 全部完成均不等于目标完成，不触发归零。新一轮实际执行清除完成标记；重连保持完成后的显示。
- `TODO` 标题右侧用 `≡ 总数`，有进行中项目时改为 `▶ 位置 / 总数`。统计压缩为一行：`✅完成 ⌛待办 ▶进行中 ✕取消`，删除 PENDING、CANCELLED、NO ACTIVE ITEM 和独立快捷键提示行。渲染完整列表，超过 5 项启用 15 行高的滚动视口，保留文字换行与滚动条，支持鼠标滚轮及 Alt+Up/Down。最近新激活的 in_progress 项自动滚入可见范围；按真实布局定位，不能按项目序号估算换行高度。相同状态更新不打断手动浏览；布局尺寸变化时重新定位当前项。5 项及以下保持自然高度。
- Core 是预算与 TODO 状态的唯一权威。首次连接/重连携带 telemetry 快照，保存成功后推送更新；客户端不自行计数，失败的 todowrite 不改变计划。切换 Session 或断连清理旧状态。

- `CONTEXT`：`contextTokens / contextLimit`；Gauge 横向占满 Telemetry 的内部可用宽度。
- `TOOLS`：优先显示本轮 Tool 名称与状态；无本轮调用时退化为 Builtin / MCP 数量。
- `MCP`：真实 Server online 状态。
- `TODO`：当前 Session 的真实 Todo items。
- `NETWORK`：仅统计当前消息列表中的 `webfetch` 调用状态。

## 5. 颜色

默认 `edex` 主题使用近黑背景、分层背景 Block、低亮度蓝灰正文和淡青色细边框：

| 语义 | 颜色职责 |
|------|----------|
| Conversation heading / active focus | 淡青色 |
| Sidebar heading / passive metadata | 暗蓝灰 |
| Connected / success | 绿色 |
| Active / waiting | 琥珀色 |
| Error / failed | 红色 |
| Sidebar background | 接近 Page 的低对比深色 |
| Conversation background | 比 Sidebar 略亮的深蓝黑 |

其他主题保留自己的调色板，但共享同一套布局与信息层级。

## 6. 交互约束

- `/` 打开 Command Menu。
- `Enter` 发送，`Shift+Enter` 换行。
- `Up/Down` 浏览历史或命令。
- `Esc` 关闭菜单；Session busy 时双击 `Esc` 取消 Task。
- 面板折叠功能必须提供键盘路径，不能只绑定 `onMouseUp`。
- Modal 面板使用单线边框；ActionBar 仅选中按钮显示强调色边框和低对比度背景，未选中按钮使用与背景同色的边框隐藏视觉边界，同时保持相同布局尺寸。按钮内容区最小宽度按文字长度奇偶为 5 或 6 个字符，奇偶不匹配时补 1 格以保证文字水平居中。

### 焦点管理

- 焦点优先级固定为：顶层 Modal > InputBar > 其他可聚焦区域；任意时刻只有一个 focused renderable。
- 终端重新激活时，若无 Modal，App 显式调用输入框 `focus()`；OpenTUI 的终端焦点事件不会自动恢复组件焦点。
- Modal 打开时输入框 `blur()`，Modal 面板通过 `focusRef` 成为焦点承载点；关闭后焦点回到输入框。
- Modal 打开期间后台全局快捷键不响应；Modal 内的列表项或 ActionBar 高亮表示当前焦点。
- 打开或关闭 Modal 不清空输入框草稿；只有发送消息或执行命令后才清空。

## 7. 实现文件

```text
src/packages/tui/src/components/App.tsx
src/packages/tui/src/components/app/AppModal.tsx
src/packages/tui/src/components/StatusBar.tsx
src/packages/tui/src/components/RuntimeSidebar.tsx
src/packages/tui/src/components/runtime/*
src/packages/tui/src/components/Sidebar.tsx
src/packages/tui/src/components/sidebar/*
src/packages/tui/src/components/ToolMessageBox.tsx
src/packages/tui/src/components/InputBar.tsx
src/packages/tui/src/components/input/*
src/packages/tui/src/components/SettingsModal.tsx
src/packages/tui/src/components/settings/*
src/packages/tui/src/components/StatusLine.tsx
src/packages/tui/src/stores/chat.ts + stores/chat/*
src/packages/tui/src/hooks/useChat.ts + chat-connection.ts + chat-messages.ts
src/packages/tui-kit/src/theme.tsx
```

Wizard 的结构化 view/reducer 位于 `src/packages/config-tui/src/wizard/`，`WizardApp.tsx`
只负责 state/reducer 编排与 view 组合。`atom config` 与 MenuApp 的 Configure 使用同一 embedded `WizardApp`，菜单由 `menu/configure-view.tsx` 基于统一 `MenuScreen` 渲染；没有独立 Advanced 页面，Workspace 编辑以覆盖层保持 wizard state。MenuScreen 在 80 列以上提供左导航/右 preview，64–79 列内联 detail，窄窗口继续按显示宽度截断。导航列表使用 OpenTUI 原生 `Select`（选中背景、滚动指示、wrap、`Shift+↑/↓`），preview 使用 `ScrollBox`；不再维护手写窗口计数。Home 宽屏使用左侧快捷入口和右侧说明，支持方向键、鼠标悬停和点击。窄屏状态位于列表上方。Session 的 History 在右栏直接显示会话，首条标记最近的 TUI 会话。Configure 的 Model Profiles、Decisions、Theme 在右栏编辑，Providers 和 Gateway 有独立管理页。Configure Save 与 Backup Import 在写入前共用白名单 `<diff>` 预览：无可见变化时 Configure 直接保存，Cancel 返回且不写盘；`.env` 只显示 key，`baseUrl` 凭据/query 与 secret 值不进入 diff。Save 使用预览快照；Import 使用 `previewId` 并在 apply 前拒绝已变化的归档/目标。

配置向导的 Gateway 视图（`GatewayModal`）显示实例来源、supervisor 状态、端口、平台和最近错误，并提供 start/stop/reload/register、check、diagnostics、编辑、install/load/pack。Check/Diagnostics 的完整事件流用可滚动、可选择的 `<code>` 渲染；Core/Gateway/Backup 无真实进度的等待使用 Spinner + 状态文本，不伪造百分比。首次运行的项目描述用 `<markdown>` 预览将写入 AGENTS.md 的段落。Menu/Config 与 Chat 都会设置终端标题并上报 best-effort program status；所有报告与 clear 使用 `id: "atom"`，不支持 OSC 7501/notification/OSC 52 的终端静默失败。Menu 内 `C` 复制 workspace/sessionId/diagnostics/diff，Chat 保留原有复制键位。config-only 实例与 supervisor 状态按 id 合并，显示 `configured / unregistered`，不代表进程状态；离线时显示 `OFFLINE`，config-only 仍可编辑。进程状态只来自 Supervisor/admin API，平台检查只来自 Client `/diagnostics`。secret 编辑使用 `SecretFieldInput` 固定宽度遮罩，列表与表单均不回显原始值；client/action 列表使用原生 Select 且保持单行，`GatewayInstanceForm` 的普通字段继续使用 `FieldInput`/`SelectableRow`。
