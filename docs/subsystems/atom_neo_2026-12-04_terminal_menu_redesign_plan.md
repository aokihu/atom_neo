# Atom Neo 终端菜单视觉改造计划

2026-12-05 · 石墨双栏与二三级交互已接入 MenuApp

## 视觉方向

采用第一版 Home 的石墨双栏。它沿用 Configure 和 Backup 的左导航、右侧内容结构，并保留现有的 `↑/↓` 操作习惯。Session 稿将 History 作为当前页面的右侧会话列表。Configure 稿展示三个页内编辑区域、保存确认层和两个三级管理页。Providers 与 Gateway 配套稿展示字段编辑、凭据输入、实例操作、安装和诊断。其他配套稿展示 `Gateway Clients → Port` 与 `Backup → Import Preview`。

截图中，Home 的大字标和全宽焦点条压过了入口名称；Gateway 把离线原因与操作排在相邻行，也缺少明确的空列表说明；Configure 与 Backup 有分栏，但内容区与状态区的留白缺少共同的节奏。统一四页的标题位置、导航缩进、焦点标记和快捷键栏，让同一个动作在各页有相同的阅读顺序。

| 元素 | 石墨配色 | 用法 |
| --- | --- | --- |
| 页面底色 | `#11151C` | 用细线边框勾勒居中的菜单面板 |
| 主文本 | `#E7EDF4` | 标题、操作与当前项名称 |
| 次要文本 | `#A5B2C2` | 版本、路径和说明 |
| 选中背景 | `#1B2430` | 只覆盖导航栏内的当前行 |
| 焦点色 | `#70D5E8` | 当前项标记及紧凑的按键提示 |
| 离线状态 | `#E9BC77` | 仅强调 `Offline` 状态值 |
| 分隔线 | `#3B4858` | 标题、正文、快捷键区之间的必要分隔 |

默认 `edex` 配置在 MenuApp 中使用此石墨配色。其他已配置主题沿用各自的颜色，以同一布局显示。字体字号由终端设置，界面用字重、色彩和字符单元建立层级。

## 页面规格

| 页面 | 导航区 | 上下文区 |
| --- | --- | --- |
| Home | `Session`、`Gateway`、`Configure`、`Backup`、`Quit`。默认焦点 `Session` | 随焦点显示一句操作说明。宽屏时在下方显示唯一一组 Gateway/Core 状态，例如 `Gateway  Offline` 与 `Core  Offline` |
| Session | `New Chat`、`History`、`Core Server`、`Back` | 左栏选中 History 时，右栏直接显示会话 ID、最近打开时间、状态和 Refresh。最近使用的 TUI 会话排在首行，同行标记 `Last session`。选中其他菜单项时，右栏显示对应说明 |
| Gateway Clients | 显示已有 client、`Refresh`、`Install client package`、`Load client directory`、`Export client package` 和 `Back`。普通模式下开发操作显示启用说明。端口仅在 Configure 内的 Gateway 页面可编辑 | 明确显示加载、空列表、离线、请求失败。离线配置项可继续编辑。目录安装入口读取 Client API，选中包和版本后执行安装动作 |
| Configure | `Providers (n) ›`、`Model Profiles`、`Decisions`、`Theme`、`Gateway ›`、`Save`、`Back` | Providers、Gateway 显示摘要并进入管理页。Model Profiles、Decisions、Theme 可在本页右栏编辑。Save 打开就地确认，Back 返回 Home |
| Backup | `Export`、`Import`、`Back` | Export 显示 `Includes config.json and .env.` 和 `A password encrypts the archive. Unencrypted export requires confirmation.`。Import 显示 `.atombak` 格式和恢复前的变更预览提示 |

页面统一使用 `ATOM NEO / <Page>`、右对齐版本号和相同的正文起始位置。第三级标题体现入口，例如 `ATOM NEO / Session / Core Server`。窄屏优先保留末级标题和版本号，折叠父级名称，长 workspace 路径使用中部省略。Gateway 和 Session 将影响当前操作的服务状态放在预览区，窄屏移到列表之前。Configure 和 Backup 把对应的状态或提示留给当前选项。

### Session 内的 History

- 左栏移动到 `History` 时，右栏自动加载会话列表，焦点留在左栏。按 `Enter` 或 `→` 转入右栏，首次进入时选中首条会话。按 `←` 或 `Esc` 从列表回到左栏的 `History`。在左栏按 `Esc` 返回 Home。
- 右栏用 `↑/↓` 移动、`Enter` 打开选中会话或执行 `Refresh`。选中会话时 `C` 复制完整 ID，`Del` 沿用确认和 active/attached 保护。底栏按当前焦点显示对应快捷键。
- `Last session` 沿用 TUI 来源规则。复用 Core 的 `lastTuiUsedAt` 降序及 `sessionId` 次序，取第一条 TUI 会话置顶，其余会话保持相对顺序。无 TUI 会话时省略标签。加载、无记录、Core 离线和查询失败都显示在 History 列表区域。
- 窄终端在当前 Session 页内切换左侧菜单与会话列表的显示。菜单选中 History 时保留进入列表的提示，进入后优先显示短 ID 和 `Last session`。标题与返回关系沿用 Session。

### Configure 的页内与三级交互

| 设置项 | 右栏内容 | 激活行为 |
| --- | --- | --- |
| Providers | Provider 数量及所配置模型的摘要。空态提示选择预设或新增 Provider | 进入 `Providers & Models`。列表管理、模型编辑与凭据输入有各自的操作上下文 |
| Model Profiles | `Advanced`、`Balanced`、`Basic` 三个模型映射和值 | 焦点移入右栏，沿用每档选择可用模型的逻辑。`Apply` 更新 Configure 草稿 |
| Decisions | `Fast model`、`Prediction`、`Post-Conversation`、`Continuation` 四项，附简短的 Jev 回退说明 | 焦点移入右栏，由现有可选值切换。`Apply` 更新草稿。需要配置 Provider 时，可通过右栏 `Providers ›` 前往并返回 Decisions |
| Theme | 主题列表、`Current` 标记、焦点主题的背景／正文／强调色样本 | `↑/↓` 浏览时只变更样本。`Enter` 应用到当前 TUI 并更新草稿，Configure 的 Save 负责持久化 |
| Gateway | 当前端口、Gateway 状态及可用的 Client 摘要 | 进入 `Gateway Clients`。实例配置、安装、启停、诊断等在管理流程内完成 |
| Save | 待保存范围与状态 | 有可审阅变更时，在 Configure 正文上打开全宽 `Review changes` 确认层，保留 Configure 标题。确认写入，取消回到原项并保留草稿。无可审阅差异时沿用已有保存行为 |
| Back | 返回 Home 的说明 | 无未保存更改时返回。有更改时使用现有放弃更改确认 |

只有进入独立页面的项加 `›`。左栏停到三个页内设置项之一时，右栏立即显示实际字段。`Enter` 或 `→` 将焦点移入右栏。编辑时以青色标示当前焦点，左栏只保留低对比的当前项。Profiles 和 Decisions 的 `↑/↓` 选择字段，`Enter` 切换值，`Tab` 到操作区。`←` 或 `Esc` 返回左栏，放弃尚未 Apply 的局部修改。窄屏在同一 Configure 页切换菜单与编辑区域。

三级页的 `Esc` 回到原入口。Decisions 内的 Providers 链接沿用当前逻辑先把选择写入 Configure 草稿，再进入管理页，返回时恢复 Decisions 编辑焦点。保存差异沿用已有白名单，`.env` 只显示键名。

### Providers & Models 管理页

Provider 表单使用固定对齐的字段列和值列。OpenTUI ScrollBox 保持选中的字段可见，底部固定显示 `Remove…`、`Cancel` 和 `Apply`。Tab 在字段与按钮之间切换，按钮区用左右键选择，默认落在 Apply。

Add Provider 从预设列表进入。右侧预览 ID、协议、端点和凭据环境变量，选用后再编辑模型与凭据。预设包括 OpenAI、Anthropic、DeepSeek、OpenRouter、Qwen、Ollama、OpenRouter Jev 和自定义端点。窄终端使用单栏，短终端保留按钮区和滚动字段。底部 Cancel 和 Use preset 的边框对齐，主按钮的填色限制在边框内，键盘焦点使用独立的边框高亮。

Remove 先显示确认与受影响的模型档位。Advanced、Balanced、Basic 或 Fast 仍引用该 Provider 时，改选模型后再移除。至少保留一个含模型的 LLM。移除只更新 Configure 草稿，外层 Save 的差异预览会显示待删除的 Provider。保留原有凭据环境变量。

| 状态 | 右栏内容 | 操作反馈 |
| --- | --- | --- |
| 选中 Provider | 识别名称、类型、模型和凭据状态。LLM 显示 Base URL、Thinking 和 Context tokens；Jev 显示 Decisions endpoint | `Enter` 或 `→` 将焦点移入右栏编辑，左栏仍显示当前 Provider |
| 编辑 Provider | 使用同一右栏呈现字段。模型列表可在右栏展开，提供新增、删除和返回字段列表的操作 | `Apply` 校验模型、端点及上下文长度，再更新 Configure 草稿。`Cancel` 放弃此次 Provider 编辑，返回左栏 |
| 更新 API key | 右栏短表单显示环境变量名和遮罩输入。已有凭据时允许留空保留原值，新建仍按现有规则验证必要字段 | `Enter` 将新值写入当前 Provider 的局部草稿，`Esc` 回到字段列表。确认 Provider 的 `Apply` 并执行外层 Configure `Save` 后才持久化 |
| 新增 Provider | 从预设或 `Add Provider` 开始。自定义项先在右栏输入 Provider ID，然后显示同一套字段编辑器 | OpenRouter Jev 入口和预填沿用现有规则。取消未完成的新建可回到 Provider 列表 |

### Gateway Clients 管理页

| 状态 | 内容 | 操作反馈 |
| --- | --- | --- |
| 选中已注册实例 | 右栏显示平台、运行状态、来源及可用端口，列出 Start、Stop、Reload、Check platform credentials、Diagnostics / logs、Edit configuration | `Enter` 或 `→` 将焦点移到操作列表，执行时显示忙碌及结果。同一实例可继续作为列表的选中上下文 |
| 选中仅配置实例 | 右栏显示 `Configured · Unregistered`、来源和现有注册／编辑动作。来源是本地目录时保留打包动作 | Gateway 离线时仍可编辑本地配置。注册与启动分别通过显式动作完成 |
| 编辑实例配置 | 右栏按 manifest 显示字段。以 Telegram 为例，包含 Bot Token、连接方式、Webhook URL、Webhook Secret。凭据只显示 `Configured` 或 `Unset`，编辑时使用遮罩 | `Save client` 走现有实例保存流程，立即保存此实例。已注册实例提示按需要 Reload 或 Restart，未注册的仍显示为待注册 |
| Install client package | 展示 Client API 返回的可用包及版本。Fake API 阶段标注 `Mock catalog`，支持浏览、模拟确认和错误重试 | 模拟操作返回明确结果，跳过下载与写入。正式发行安装可接现有官方包安装流程 |
| Load / Export / Port | 加载和导出在普通模式显示启用说明，在开发模式显示目录输入。端口表单仅从 Configure 可用 | 目录加载保存配置但不自动启动。导出经现有打包逻辑生成安装包。端口修改进入 Configure 草稿 |
| 平台检查与诊断 | 正文扩为全宽可滚动读区。事件按时间、级别、阶段、消息显示，平台检查结果与本地日志各自说明来源 | `C` 复制脱敏日志，`PgUp/PgDn` 滚动，`Esc` 回实例操作。加载失败时留在原实例并显示原因 |

两个管理页宽屏都以左栏选择对象、右栏处理当前对象。短编辑器仍在右栏；窄屏时按焦点切换同页主体，保留父级标题和返回语义。输入控件或诊断区接管焦点时，左栏操作暂停。

## 第三级规格

左栏用于选择或输入，右栏解释当前动作、约束和结果。日志与差异使用全宽阅读区，操作放在正文与快捷键之间。字段校验紧跟相关输入，任务执行中在同一区域显示状态。短表单接管焦点后，底栏切换到输入相关快捷键。

| 入口 | 页面与内容 | 操作反馈 |
| --- | --- | --- |
| Session → Core Server | 左侧 Start Server、Stop Server、Attach Server、Back。右侧显示 Core 状态和所选动作的效果 | Core 在线时 Start 提示使用 Attach。Core 离线时 Stop、Attach 显示原因。停止状态显示在操作区 |
| Gateway Clients 内的 Client 与 Port | 左侧保留导航，右侧展示实例操作。Configure 入口额外提供端口表单，说明 `1–65535` 和重启要求 | 实例操作显示执行中、成功或失败。端口先更新草稿，确认 Configure Save 后写入 |
| Gateway Clients 内的 Install / Dev Load / Dev Pack | 普通安装使用 API 目录。开发模式的 Load / Pack 用目录输入，Load 保留可选实例 ID | 按 Enter 选择目录条目或执行显式操作，完成后显示结果，失败可重试 |
| Configure → Providers & Models | 左侧显示已配置 Provider 或空态预设，以及 Add Provider。右侧显示所选项的摘要和编辑器 | Apply 更新 Configure 草稿，左栏 `Esc` 或 Back 回到调用入口 |
| Configure → Gateway Clients | 复用 Gateway Clients 管理页，显示实例、现有操作和 Gateway 端口 | `Esc` 或 Back 回 Configure。端口修改先进入 Configure 草稿。安装和服务动作沿用各自的执行时点与反馈 |
| Backup → Export | 顺序展示路径、可选密码和密码确认。右侧说明 `config.json`、`.env` 以及是否加密 | 明文确认明确指出归档包含明文 API Key。密码字段用遮罩，路径和密码错误在当前步骤显示 |
| Backup → Import | 顺序展示归档路径、加密归档密码、`.env` Merge 或 Replace、全宽 Import Preview | 预览显示模式、目标 workspace 和文件差异，`.env` 只显示键名。确认前可返回模式选择，提交时沿用现有 guard 与反馈 |

会话 ID、时间、端口和导入差异都是视觉稿的示例数据。快捷键仅在当前上下文有效时显示，例如直接进入 Gateway Clients 时有 `W`，Configure 内部入口、字段输入和确认层各按自己的能力显示。

| 终端字符列 | 布局 |
| --- | --- |
| ≥80 | 左侧紧凑导航，右侧预览，正文上沿对齐 |
| 64–79 | 单列，行尾保留空间允许的简短说明 |
| <64 | 单列短标签，保留焦点、状态和快捷键，按字符显示宽度截断 |

## 实施顺序与验收

1. 统一四边边框、居中布局、顶栏、正文与底栏，先用 Home 验证导航和尺寸。保留 `↑/↓`、`Enter`、`W`、`C`、`Esc` 以及现有的宽屏鼠标选择和激活。
2. 接入 Session、Gateway Clients、Configure 和 Backup。按选定视觉方向检查它们的二级入口、第三层列表、字段和全宽预览。
3. 在 `100×34`、`80×24`、`64×24`、`40×18` 检查真实 OpenTUI 字符布局，包括长路径、缩放后的焦点可见性、未知服务状态、字段错误、取消与返回。验证 Configure 页内编辑、Provider 返回焦点、Theme 预览与应用、Save 确认的焦点隔离，以及窄屏日志和差异可读性。通过 `config-tui` 测试和类型检查后更新现状文档。

关联文档 [文件与示例](./atom_neo_2026-12-04_terminal_menu_redesign_code_and_file.md)、[组件与交互关系](./atom_neo_2026-12-04_terminal_menu_redesign_graph.md)。
