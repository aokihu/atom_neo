# Atom Neo — OpenTUI 视觉增强开发计划

> 项目：`atom_neo`
> 日期：2026-11-24
> 开发目标：`opentui_visual_enhancement`
> 状态：**M1–M5 已实施；M6 跳过（非零风险）**。
>
> 关联：
> - [TUI 界面规格](../docs/tui-interface.md)
> - 文件级改动见 [code_and_file](./atom_neo_2026-11-24_opentui_visual_enhancement_code_and_file.md)
> - 关系图见 [graph](./atom_neo_2026-11-24_opentui_visual_enhancement_graph.md)
> - 现有 Menu/Config 设计：[2026-11-20 视觉统一计划](../docs/subsystems/atom_neo_2026-11-20_menu_config_visual_unification_plan.md)

---

## 1. 背景

当前 Atom 的 Menu/Config TUI 已经完成统一 Shell、左右分栏、响应式布局，但视觉仍以：

- 单个边框
- 文本行
- 自定义 `SelectableRow`
- 手写 10 行滚动窗口

为主，尚未充分发挥 OpenTUI 的原生控件、富内容、动画和终端集成能力。

OpenTUI 官方 examples/docs 的核心特色不是“更多边框”，而是：

- 原生 `Select` / `TabSelect`
- `ScrollBox` / 滚动指示
- `Diff` / `Code` / `Markdown` 富内容
- `ASCIIFont` 品牌字
- 进度、Timeline 动画
- Program Status / Notifications / Terminal Title
- 鼠标、焦点、选择、剪贴板

目标是把 Atom TUI 从“带边框的表单”升级为 **可操作的终端控制台**。

---

## 2. 版本与能力基线

当前项目：

```text
OpenTUI core/react = 0.8.4
Atom version       = 1.25.0
```

React 0.8.4 已可用：

- `<select>`
- `<tab-select>`
- `<scrollbox>`
- `<diff>`
- `<code>`
- `<markdown>`
- `<ascii-font>`

Core-only / 需额外接入：

- `TextTableRenderable`
- `ScrollBarRenderable`
- `SliderRenderable`
- `@opentui/qrcode`（未安装）

终端 API：

- `renderer.setProgramStatus`（0.8.1+）
- `renderer.triggerNotification`
- Terminal title / clipboard / selection

不在本计划内：

- 升级 OpenTUI 版本（除非单独评估）
- 3D / 视频 / 音频
- 服务端/CLI 协议变化

---

## 3. 目标

### 3.1 视觉目标

- Home 从“列表”变为“命令甲板”
- Configure 从“表单”变为“可审查的配置工具”
- History / Gateway 从“纯文本行”变为“状态化数据面板”
- 交互从“只能键盘”变为“键盘 + 鼠标 + 焦点可见”
- 长任务从“文字提示”变为“进度 + 终端通知”

### 3.2 非目标

- 不改变 Gateway、Backup、Core 的后端行为
- 不改变 CLI 命令和配置合并规则
- 不引入第二套主题系统
- 不为动画而动画
- 不在配置菜单中使用 3D、视频、音频
- 不强制所有页面使用 ASCIIFont

---

## 4. 设计原则

1. **原生优先**：能用 OpenTUI 原生 `Select` / `TabSelect` / `ScrollBox`，不再手写同类行为。
2. **信息优先**：装饰服务于状态、层级和操作，不堆叠纯视觉噪音。
3. **键盘优先，鼠标增强**：所有操作必须可用键盘完成；鼠标是加速器，不是唯一入口。
4. **窄屏退化**：100 / 64 / 40 列必须可读；ASCIIFont 只在空间足够时显示。
5. **单一面板语言**：圆角/单线边框、状态 chip、选中背景、焦点边框保持一致。
6. **可审查的配置**：保存/导入前展示 diff，而不是只给“Saved”。

---

## 5. 分期计划

## M1 — 原生选择与滚动基础

### 目标

替换手写列表和滚动窗口，建立统一的交互底座。

### 任务

- 新增 `menu/menu-select.tsx`：
  - 封装 React `<select>` / `SelectRenderable`
  - options 支持 `name`、`description`、`value`
  - 开启 `showDescription`、`showScrollIndicator`、`wrapSelection`
  - `Shift+↑/↓` fast scroll
  - 焦点边框、选中背景、hover
  - 保留 `onSelectionChange` 驱动右侧 preview
- `MenuScreen` 使用 `MenuSelect` 替换 `SelectableRow` 列表
- 新增 `menu/menu-tabs.tsx`（可选，供后续 History 过滤 / Configure 分区使用）
- 新增 `menu/menu-scroll.tsx`：
  - 封装 `<scrollbox>`
  - sticky scroll / wheel / PageUp/PageDown / Home/End
  - 用于右侧 preview、History、Gateway diagnostics
- `GatewayModal` 的 clients/actions 列表改用 `MenuSelect`
- 保留现有键盘：
  - ↑/↓、Enter、Esc、Del
  - 不破坏菜单路由和确认层
- 64/40 列保持单列；原生 select 在窄屏隐藏 description

### 验收

- 所有列表可用键盘和鼠标操作
- 长列表不再依赖手写 `maxVisible`
- 100/64/40 列无折行
- 现有 MenuApp 测试通过

---

## M2 — Home 命令甲板

### 目标

让 Home 成为“应用控制台”，而不是五项列表。

### 任务

- 新增 `menu/home-dashboard.tsx`：
  - `ASCIIFont` 品牌字（仅 Home / 空状态）
  - 快捷卡片：Session、Gateway、Configure、Backup、Quit
  - 最近会话/最近备份摘要（可选）
- `ASCIIFont` 使用 `tiny`：
  - `>= 100` 列显示
  - `80–99` 列改为普通 `ATOM NEO` 标题
- **最终交互**：`>=80` 列由 **竖向 QuickCards** 独占导航（每卡占满宽度；正常高度 label + detail 两行，24/26 行终端退化为单行 `label · detail`）；卡片之间 1 行空白，隐藏 Select 与右侧 preview。顶部 MenuStatus 已显示 workspace/Core/Gateway，因此不再重复 chip。`<80` 列隐藏 QuickCards，保留含 Quit 的原生 Select 列表。
- 快捷卡片仅支持 ↑/↓/Enter，hover 选中、mouse click 激活；不使用左右方向键网格。
- 品牌（ASCII 或文本）与第一张卡片之间保留 2 行垂直留白；卡片之间 1 行空白。正常高度使用两行卡片并通过 Home 专用 27 行 shell 容纳；24/26 行使用单行 `label · detail` 紧凑卡片，不溢出。

### 验收

- Home 在 100/64/40 列均可用
- ASCIIFont 不挤压状态和列表
- 不改变 Home → 各页面的路由

---

## M3 — Configure Diff 预览

### 目标

保存配置前可审查变更，体现 OpenTUI 的 `Diff` 能力。

### 任务

- 新增 `menu/config-diff.ts`：
  - 将用户配置与当前编辑状态归一化为统一 diff
  - 覆盖 `tui.theme`、`providerProfiles`、`providers`（models/thinking/baseUrl/contextLimit/apiKeyEnv）、`decisionMode`、`gateway.port`、`gateway.clients`（id / package id@version 或 directory / stdio）、`transport.maxOutputTokens`
  - `baseUrl` 去掉 username/password/query/hash；`.env` 只显示 key 名，不显示 secret 值
  - `redactDiagnosticText` 过滤 token/secret/apiKey/password/authorization 等字段值
- `Configure → Save & Exit` 前显示 `<diff>`：
  - unified 视图
  - 行号 + 增删颜色
  - 无变更时直接保存
  - 确认写入使用**预览时的 config.json 快照**；预览后的外部修改会被覆盖/丢弃，需要重新预览
- Backup Import：
  - 选择归档后先显示 config/env diff
  - 预览返回 `previewId`；apply 前重新 plan 并比较 config/env，归档或目标变化时拒绝写入
- 保存成功后停留 Configure，显示 Saved

### 验收

- 修改 theme / provider / port 后能正确显示 diff
- secret 不进入 diff
- Cancel 不写文件
- 现有 Save/Import 行为不回归

---

## M4 — 富诊断与进度

### 目标

让 Gateway/Core/Backup 的等待和诊断有真实反馈。

### 任务

- Gateway diagnostics/logs 使用 `<code>`：
  - 支持 JSON 语法高亮
  - 流式追加
  - 可滚动、可选择
- Help / About / AGENTS.md 摘要使用 `<markdown>`
- Core Start/Stop、Gateway Install/Reload、Backup Export/Import：
  - 进度条 `████░░░░`
  - spinner
  - 失败/成功状态 chip
- 用 `Timeline` 做短过渡（可选）：
  - 选中行
  - 面板切换
  - 不要全局动画

### 验收

- 长任务有可见进度
- 诊断内容可滚动/选择
- 不阻塞键盘输入

---

## M5 — 终端集成

### 目标

让 Atom 在 Herdr / 支持的终端里像原生应用。

### 任务

- `renderer.setProgramStatus`：
  - 所有报告固定 `id: "atom"`；`clear` 也必须带 `id: "atom"`，只清理 Atom 记录，不能清空其他程序
  - idle / working / blocked / done / error
  - 任务开始/完成/取消时更新；Chat 仅在 busy ≥5 秒时发送完成通知
- `renderer.triggerNotification`：
  - 长任务完成
  - Backup 完成
  - Core 停止
- Terminal title：
  - `ATOM NEO · <page> · <workspace>`
- Clipboard：
  - 复制 sessionId / workspace / 诊断文本
- 文本选择：
  - 日志、diff、code 可选中

### 验收

- 支持的终端显示 notification/status
- 不支持的终端静默失败，不影响 TUI
- Herdr pane 中无布局回归

---

## M6 — 可选增强

### 任务

- `TextTableRenderable`（Core renderable）：
  - History 表格：Session / Status / Last used
  - Gateway：Client / State / Platform / Port
- `@opentui/qrcode/react`：
  - 仅在未来 Gateway 支持扫码配对时接入
- Chat TUI `split-footer`：
  - 独立长期计划，不与 Menu/Config 同批

### 验收

- 不影响 M1–M5
- 有独立 feature flag / 回滚点

---

## 6. 布局提案

### 6.1 Home

```text
╭─ ATOM NEO · Home ──────────────────────── v1.25.0 ─╮
│ workspace: /Volumes/Projects/atom_neo             │
│ Gateway: offline  Core: online                     │
│                                                    │
│  █▀█ ▀█▀ █▀█ █▀▄  █▄ █ █▀▀ █▀█                    │
│  █▀█  █  █ █ █ █  █ ▀█ ██▄ █▄█                    │
│                                                    │
│  ▸ Session                                            │
│    Chat · History                                     │
│    Gateway                                            │
│    Clients · Port                                     │
│    Configure                                          │
│    Providers · Theme                                  │
│    Backup                                             │
│    Export · Import                                    │
│    Quit                                               │
│    Close Atom Neo                                     │
╰────────────────────────────────────────────────────╯
```

Home `>=80` 列只用竖向卡片导航；顶部 MenuStatus 已提供 workspace/Core/Gateway，dashboard 不再重复状态 chip。

### 6.2 Configure + Diff

```text
╭─ ATOM NEO · Configure ─────────────────── v1.25.0 ─╮
│ Providers   Profiles   Decisions   Theme            │
│ ─────────                                           │
│ ❯ Theme            │  CHANGE PREVIEW                │
│   Gateway          │  - theme: edex                 │
│   Save & Exit      │  + theme: tokyo-night          │
│                    │  + gateway.port: 3000          │
│ ↑/↓ move · Enter open · W workspace · Esc back      │
╰─────────────────────────────────────────────────────╯
```

### 6.3 History

```text
╭─ History ──────────────────────────────── v1.25.0 ─╮
│ All   Active   Attached                             │
│                                                     │
│ Session           Status       Last used            │
│ ses_01…           ● active     12:30                │
│ ses_02…           ● attached   11:02                │
│ ses_03…           ○ idle       10:48                │
╰─────────────────────────────────────────────────────╯
```

---

## 7. 验收标准

- `bun test` 0 fail
- PTY 26+（100/64/40）
- `typecheck` / `typecheck:node` / `docs:check` / `git diff --check`
- 键盘完整可用；鼠标可选
- 无 secret 进入日志/diff/通知
- 无布局跳动（Herdr pane）
- 现有 Gateway/Backup/Core/Session 行为不回归

---

## 8. 风险

| 风险 | 缓解 |
|---|---|
| 原生 Select 与现有 Modal 键盘冲突 | 先在 MenuScreen 试点；保留 Esc/Del 处理 |
| ScrollBox 嵌套 Modal 焦点问题 | 统一焦点上下文；补 PTY |
| Diff 生成错误/泄露 secret | 只 diff 白名单字段；env 只显示 key |
| ASCIIFont 挤压窄屏 | 仅 >=100 列显示 |
| 动画影响性能 | 只做进度/spinner，不做全局动画 |
| TextTable/QR 版本限制 | 放 M6，独立评估 |
| split-footer 影响 chat | 长期独立计划 |

---

## 9. 参考资料

- [OpenTUI Select](https://opentui.com/docs/components/select)
- [OpenTUI TabSelect](https://opentui.com/docs/components/tab-select)
- [OpenTUI ScrollBox](https://opentui.com/docs/components/scrollbox)
- [OpenTUI Diff](https://opentui.com/docs/components/diff)
- [OpenTUI Code](https://opentui.com/docs/components/code)
- [OpenTUI Markdown](https://opentui.com/docs/components/markdown)
- [OpenTUI ASCIIFont](https://opentui.com/docs/components/ascii-font)
- [OpenTUI Program Status](https://opentui.com/docs/application-apis/program-status)
- [OpenTUI Notifications](https://opentui.com/docs/core-concepts/notifications)
- [OpenTUI Animation](https://opentui.com/docs/application-apis/animation)
- `packages/examples/src/input-select-layout-demo.ts`
- `packages/examples/src/tab-select-demo.ts`
- `packages/examples/src/scroll-example.ts`
- `packages/examples/src/diff-demo.ts`
- `packages/examples/src/ascii-font-selection-demo.ts`
- `packages/examples/src/program-status-demo.ts`
- `packages/examples/src/notification-demo.ts`
- `packages/examples/src/split-footer-streaming-demo.ts`

---

## 10. 实施与验证（2026-11-25）

- M1–M5 已实施；M6 跳过（TextTable/ScrollBar/QR/split-footer 非零风险）。
- Home 最终采用“竖向卡片为主”：`>=80` 列 QuickCards 纵向独占导航（label + detail 完整显示），`<80` 列原生 Select；顶部 MenuStatus 是唯一 workspace/Core/Gateway 状态来源。
- Save & Exit 使用预览快照写入；Backup Import 使用 `previewId` 并在 apply 前复核归档/目标。
- Program Status 全部带 `id: "atom"`，`clear` 只清理 Atom 记录。
- Diff/诊断复制对 baseUrl 凭据/query 与 secret 字段值做脱敏。
- 验证：`config-tui + tui-kit` 全量、全量 `bun test`、PTY 26 项、`typecheck`、`typecheck:node`、`docs:check`、`git diff --check` 均通过。
- Home `>=80` 列 `MenuScreen` 使用 `brandTitle={false}`，dashboard 品牌唯一；`<80` 列保留 `ATOM NEO · Home`。
- Import 预览采用单条策略：新 preview 清空旧 preview，旧 id 报 preview expired；取消后 Map 最多保留一条，不再增长。
- 终端完成通知使用中性文案 `Task ended`（失败/取消也会结束）。
- 剩余 MINOR（不阻塞）：preview 右侧滚动区未默认聚焦键盘；OSC52 在无系统剪贴板 fallback 的终端只走终端协议。
