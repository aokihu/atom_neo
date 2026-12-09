# Atom Neo Configure UI 统一设计计划

2026-12-08 · 已确认实施

## 目标与适用范围

让用户从界面上辨认哪些值可选择、哪些需要输入、哪些会打开下一层，以及每个操作会在何时生效。沿用已确认的石墨色背景、居中细边框、双栏布局和等宽字体。覆盖 `atom menu → Configure` 和 `atom config` 共用的设置界面，以及其进入的 Providers 与 Gateway 管理流程。

本计划在 [终端菜单改版计划](./atom_neo_2026-12-04_terminal_menu_redesign_plan.md) 的基础上细化 Configure 规格。两份设计对 Configure 控件与交互描述有差异时，以本文为准。运行现状见 [启动菜单](./startup-menu.md) 与 [Gateway Client 契约](../communication/gateway-client-design.md)。

实施依据见 [文件与示例](./atom_neo_2026-12-08_configure_ui_design_code_and_file.md) 和 [组件与焦点关系](./atom_neo_2026-12-08_configure_ui_design_graph.md)。

## 页面层级

| Configure 入口 | 选中后右栏显示 | 操作范围与返回 |
|---|---|---|
| Providers (n) `›` | Provider 数量与模型摘要。空态提示 `Add Provider` | 进入独立的 Providers & Models 管理页，返回时恢复来源焦点 |
| Model Profiles | Advanced、Balanced、Basic 的模型值 | 在右栏选模型，Apply 或 Cancel 后回到 Configure 左栏的原项 |
| Decisions | Fast model、Prediction、Post-Conversation、Continuation | 在右栏选值。可前往 Providers 管理，返回后继续编辑 Decisions |
| Theme | 主题列表、当前主题及配色预览 | 在右栏浏览与应用，Esc 返回 Configure 左栏 |
| Gateway `›` | 服务状态、当前配置端口和 Client 摘要 | 进入 Gateway Clients 管理页，返回时恢复 Configure 的 Gateway 焦点 |
| Save | 待保存状态及写入范围 | 有可审阅变更时打开全宽 Review changes，取消后保留草稿 |
| Back | 返回 Home 的提示 | 有未保存更改时显示 Discard 确认 |

Providers 和 Gateway 是需要独立管理上下文的三级页。页内编辑、下拉列表和完整变更预览都使用当前页面的内容区域。Providers 内的 Models、Gateway 内的实例操作是管理页中的右栏子视图，保留左栏的当前项。两处进入 Gateway Clients 时复用同一管理界面，返回各自的来源位置。

## 布局与控件

- 标题、版本号、工作区和服务状态使用共享菜单框架。外框在可用终端区域内水平、垂直居中。正文按页面和终端留白确定高度，短内容保持紧凑。长表单、选项和日志在内容区域内滚动，操作栏与快捷键区保持可见。
- 双栏左侧保留导航，右侧将低亮度字段名和高对比值分列对齐。键盘焦点使用青色边框或行高亮，左侧当前项在右栏编辑时使用低对比底色。错误和离线状态同时使用文字与主题状态色。
- Apply、Cancel、Use preset、Save、Save client 使用同一按钮栏样式与高度。主按钮的填色限制在边框内，焦点由独立边框或焦点色标明。Remove 使用危险色，确认动作保留独立提示。
- 窄终端沿用菜单框架的单栏切换。字段列可缩短，长模型值按终端列宽截断，尾部图标预留独立字符列。下拉列表随当前字段保持可见，上下空间不足时使用有限可滚动区域。右栏操作、错误与快捷键优先保留。

| 控件 | 字段末尾或状态标记 | 行为 |
|---|---|---|
| 下拉选择 | 收起 `▾`，展开 `▴` | 从已知值中选一项。浮层与值栏对齐，优先向下展开，空间不足时可向上展开。`✓` 标记当前值，字段和按钮保持原位 |
| 导航入口 | `›` | 打开管理页或右栏子视图，例如 Providers 内的 Models |
| 文本与数字输入 | 静态值无尾部符号，进入编辑后显示光标 | Base URL、Context tokens、环境变量、Gateway port、目录与实例 ID |
| 凭据输入 | `Configured`、`Unset` 或固定宽度遮罩 | API Key、Bot Token、Webhook Secret 等走遮罩输入 |
| 常驻列表 | 行高亮或 `▸` 标记焦点，按业务需要使用 `✓` | Theme、Provider presets、Gateway Client catalog 保持可见以支持浏览和预览 |
| 只读摘要 | 普通文本或状态文字 | Provider 协议预览、端口摘要、服务状态和主题色样 |

### 焦点与键盘

| 当前区域 | 按键与结果 |
|---|---|
| Configure 左栏 | `↑/↓` 移动并更新右栏预览，`Enter` 或 `→` 进入当前项，`W` 打开 WorkspacePicker |
| 表单字段 | `↑/↓` 移动，`Enter` 打开选择器或字段编辑，`Tab` 移至操作区，`Esc` 或 `←` 返回父级。鼠标点击可直接聚焦并打开字段 |
| 展开的下拉 | 初始焦点落在当前选中值。移动焦点只改变高亮，`Enter` 确认选项并回到原字段，`Esc` 收起并保留原值 |
| 操作按钮栏 | `←/→` 切换按钮，`Enter` 执行。表单内用 `Tab` 与 `Shift+Tab` 在字段区与操作区间切换 |
| 全宽 Review changes | `↑/↓` 滚动差异，`C` 复制脱敏差异，`Tab` 进入操作区，`Esc` 取消审阅 |

下拉、输入框和确认层打开时由当前层独占键盘。一次按键只执行一个动作，关闭后恢复到触发它的字段或按钮。页脚随焦点改变，例如 `Enter open list` 与 `Enter select` 分别用于收起和展开状态。切换工作区沿用现有草稿丢弃确认。

## 字段与页面规格

### Model Profiles 与 Decisions

| 页面与字段 | 选项来源 | 确认与异常处理 |
|---|---|---|
| Model Profiles 的 Advanced、Balanced、Basic | Configure 草稿中已配置的 LLM 模型，以 `provider/model` 显示 | 三项独立选择。缺少可选模型时保留已有值并提示去 Providers 添加。已有值已失效时标记不可用，待用户选定新模型 |
| Decisions 的 Fast model | `Use Basic` 加上现有 Decisions 允许的模型 | `Use Basic` 表示继承 Basic。选择后清除独立 Fast override |
| Prediction、Post-Conversation | Jev、Legacy | 选择写入本次表单，保留 Jev 不可用时的回退说明 |
| Continuation | Jev、Rules | 同上 |

这两页的下拉选择先修改表单局部草稿。Apply 更新 Configure 草稿，Cancel 放弃本次表单改动。`Providers ›` 沿用已有流程，先将 Decisions 的本次选择更新到 Configure 草稿，再打开 Providers，返回时恢复 Decisions 焦点。

### Providers & Models

| 区域 | 规格 |
|---|---|
| 列表与新增 | 左栏列出已配置项及 `Add Provider`。新增使用常驻预设列表和右侧只读预览，包含 OpenAI、Anthropic、DeepSeek、OpenRouter、Qwen、Ollama、OpenRouter Jev、Custom endpoint |
| 字段编辑 | Type 使用 LLM / Jev 下拉。LLM 的 Thinking 使用 Enabled / Disabled / Adaptive 下拉，显示 Base URL、Context tokens。Jev 显示 Decisions endpoint。Models `›` 进入同栏的模型增删界面 |
| 凭据 | API Key 只显示配置状态和遮罩。URL、环境变量名与数值通过输入框编辑。已有 Key 留空沿用旧值。Apply 复用模型、端点和凭据规则校验 |
| 移除 | Remove 显示确认及受影响的档位。现有 Advanced、Balanced、Basic 或 Fast 引用需先处理，工作区至少保留一个含模型的 LLM。确认移除更新 Configure 草稿，原凭据保留，外层 Save 显示 Provider 删除差异 |

### Theme

用常驻列表显示全部可用主题。选中行仅刷新预览色样，当前主题用 `✓` 标记，预览行用青色高亮。右侧展示 Background、Text、Accent 与当前主题名。Enter 或 Apply 将选中主题应用到当前 TUI 并更新 Configure 草稿。Cancel 或 Esc 放弃尚未应用的预览，退出 Configure 并丢弃草稿时恢复已保存配色。外层 Save 负责持久化 `tui.theme`。

### Gateway Clients 与端口

| 区域 | 规格 | 生效时点 |
|---|---|---|
| Clients & actions | 左栏显示实例、Refresh、Install、Dev 操作。右栏显示详情、注册状态及可用操作。离线仍可编辑仅配置的实例 | 注册、启停、Reload、Restart、诊断沿用现有动作边界。异步操作有执行中、失败与完成反馈 |
| Install client package | 通过现有目录接口读取名称和版本。覆盖加载、空列表、失败与重试。Fake API 暂用 Telegram、Discord、Slack 示例数据，明确标记 `Mock catalog` | `Simulate install` 执行模拟安装并显示结果。真实目录与安装接入另行实施 |
| Load client directory | Dev 入口始终可见。普通模式显示启用说明。设置 `ATOM_GATEWAY_DEV=1` 后可输入目录和可选实例 ID | 按现有目录加载流程保存实例配置。启动由显式操作触发 |
| Export client package | Dev 入口始终可见。开发模式输入 Client 目录，复用现有 pack 逻辑 | 生成安装包，默认输出到 Client 目录的 `dist/` |
| 实例配置 | 根据 manifest 渲染字段。含 `enum` 的字段用下拉，例如 Telegram 的「连接方式」提供 `longpoll` 和 `webhook`。Webhook URL 与凭据使用对应的输入控件 | `Save client` 立即保存当前实例配置。已注册实例按需提示 Reload 或 Restart |
| Gateway port | **唯一编辑入口为 Configure → Gateway → Gateway port**。右栏显示当前配置端口、新端口输入及 `1–65535` 校验。Home → Gateway 仅展示端口或指向 Configure | Apply 更新 Configure 草稿。外层 Save 写盘后重启 Gateway 生效 |

### Save 与取消

- Review changes 使用全宽正文、可滚动差异和固定按钮栏。新增、修改和删除沿用现有白名单。API Key 或 Token 保持遮罩，`.env` 仅展示变更的变量名，URL 中的凭据、查询参数与片段从预览省略。
- Save 确认后写入所属工作区的 `config.json` 与需要更新的 `.env`。成功后留在 Configure，清除 dirty 状态并显示 Saved。失败保留草稿及错误提示。审阅取消仅关闭当前层。无可审阅差异时继续沿用现有保存路径。
- Apply 和 Cancel 的范围是当前表单，外层 Save 和 Discard 的范围是整个 Configure 草稿。Gateway 实例保存与开发操作使用各自入口的反馈。
- 当前 Review changes 根据进入审阅时读取的 `config.json` 快照提交。已有测试明确覆盖该行为。本次采用现有写入契约，避免把视觉改版和配置合并策略混在一次改动中。

## 实施顺序与复用边界

| 阶段 | 实施内容 | 复用位置 |
|---|---|---|
| 1. 通用字段与下拉 | 提取标签列、值列、尾部标记和展开列表的共同渲染。让下拉自身管理候选焦点，表单拥有已确认的值 | `ProviderFieldRow` 的列宽与配色、OpenTUI 原生 Select 的导航和滚动、`MenuSelect`、`FieldInput`、`SecretFieldInput`、`ModalActionBar` |
| 2. Configure 右栏 | 接入 Profiles、Decisions 和 Theme，替换轮换值交互。让触发器、按钮、窄屏和页脚共享同一套焦点规则 | `ConfigureView`、`ProfilesModal`、`DecisionsModal`、`ThemeModal`、wizard reducer |
| 3. 两个管理页 | 接入 Provider Type／Thinking 和 Gateway manifest enum。整理预设、模型子视图、Fake API 安装和端口输入的按钮与状态 | `ProvidersModal`、`ProviderEditor`、`ProviderPresets`、`GatewayModal`、`GatewayClientCatalog`、`GatewayInstanceForm` |
| 4. 保存与回归 | 对齐全宽审阅、取消、回焦与草稿状态。补齐真实字符布局和两种启动入口的回归验证 | `MenuDiffConfirm`、`useWizardSave`、`wizard-commit`、OpenTUI 测试渲染器 |

先用实际终端验证通用下拉，再复用到各页。Configure 入口、服务动作、存储格式以及首次运行向导的步骤继续使用现有业务逻辑。首启中复用的表单如采用新组件，沿用首启的 Back、Continue 和 Save 流程。

## 验收

| 场景 | 通过条件 |
|---|---|
| 静态辨识 | 所有有固定选项的下拉字段都有右侧箭头。Models 显示导航符号。输入框、只读值与常驻列表能直接区分 |
| 展开与关闭 | 键盘和鼠标均可打开。浮层覆盖相邻值栏，展开与收起时字段和按钮行坐标一致。长列表可滚动，当前值与焦点可同时识别。Enter 选定、Esc 取消，关闭后焦点停在原字段 |
| 值与草稿 | 未确认选项不改变字段。Cancel 不采纳本次表单改动。Apply 后跨页保留，外层 Save 写盘。Fast 从显式模型改为 Use Basic 后重新打开仍正确 |
| Provider 管理 | 预设列表可浏览，Use preset 与 Cancel 等高。受引用的 Provider 有移除提示。密钥输入与保存差异不显示明文 |
| Gateway | 模拟安装有明确提示且不产生真实实例。Dev 加载与打包可达。Telegram 枚举可选。端口只有一处可编辑，非法值留在原字段，合法值经外层 Save 持久化 |
| Theme 与保存 | 预览不会提前应用。确认后切换当前配色，放弃未保存的主题可恢复。审阅取消保留草稿，保存失败显示错误并可重试 |
| 尺寸与焦点 | 在 `100×34`、`80×24`、`64×24`、`40×18` 验证外框居中、窄屏切换、长模型名、含中文字段、焦点可见性与快捷键隔离 |
| 入口与兼容性 | `atom menu → Configure` 和 `atom config` 行为一致。Gateway 返回正确来源。既有配置、首次运行流程和工作区切换通过回归测试 |

## 设计稿

- [Model Profiles Dropdown States.png](https://chatgpt.com/library?file_id=libfile_42ec2e19bc488191b5a62bb934bacefb&account_id=personal)
- [ATOM NEO configuration board.png](https://chatgpt.com/library?file_id=libfile_fe039ca2654081918ec7c57e4e912ef8&account_id=personal)
- [Atom Neo theme and save review.png](https://chatgpt.com/library?file_id=libfile_7868cecff564819186da0d05663dfedc&account_id=personal)
- [Gateway clients and port setup.png](https://chatgpt.com/library?file_id=libfile_efa84b7d3ba08191a3be4c5ecb902e50&account_id=personal)
