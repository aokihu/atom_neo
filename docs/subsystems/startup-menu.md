# Startup Menu / MenuApp

> 状态：M1–M5 MenuApp 统一入口。旧 plain `MenuFlow` / `startMenu` 交互已移除；历史变更见 [startup-menu-changelog.md](../records/startup-menu-changelog.md)。

`atom menu` 打开统一的 OpenTUI MenuApp，同时承载启动菜单与配置入口：

```text
ATOM NEO
workspace: /path/to/sandbox
Gateway: online|offline    Core: online|offline

Session
├─ New Chat
├─ Continue Chat
├─ History
└─ Core Server
   ├─ Start Server
   ├─ Stop Server
   └─ Attach Server
Gateway
└─ GatewayModal（W workspace）
Configure（W workspace）
├─ Providers & Models
├─ Model Profiles
├─ Decisions
├─ Theme
├─ Gateway → GatewayModal（真实入口）
├─ Save
└─ Back
Backup
├─ Export
└─ Import
Quit
```

## CLI

```bash
atom menu
atom config
atom config gateway [--sandbox <path>]
```

- `atom menu`：从 Home 开始。
- `atom config`：一步打开统一的 Configure 设置页，与 `atom menu → Configure` 完全一致。
- `atom config gateway`：
  - 目标 sandbox 存在 `config.json`：直接进入 Gateway 配置；
  - 目标 sandbox 没有配置：进入 Configure，并显示 `No config.json in <workspace>. Configure it first.`；不打开 Workspace 输入；
  - 路由判定只做只读检查，不会因为打开菜单而创建 `config.json`。
- `atom --config`、`atom --config --gateway` 已移除，必须被 CLI 拒绝。
- 非 TTY 的 `atom menu` / `atom config` / `atom config gateway` 明确报错，且不写 `config.json`。
- `atom gateway ...` 子命令保持不变。

## 全局 Workspace 与状态

- MenuApp 维护单一 workspace；Session、History、Core Server、Gateway、Configure、Backup 全部使用它。
- 顶栏第一行左侧 `ATOM NEO · <页面名>`、右侧 muted 版本号（`Modal.headerRight`，同一行右对齐）；breadcrumb 只显示标题未体现的父级上下文。
- `breadcrumbFor` 对 Home/Session/History/Core Server/Configure/Backup/Export/Import 返回 `undefined`，不渲染 breadcrumb 行，workspace 直接跟随标题行。
- 顶级 Gateway（back=Home）标题已是 `Gateway`，不显示 breadcrumb；Configure → Gateway 显示 `Home / Configure / Gateway`。Providers/Theme 显示多段父级 breadcrumb。只有 MenuScreen 页面显示 workspace + Gateway/Core 状态。
- 标题、breadcrumb、workspace 使用同一左缩进；宽度按 `@atom-neo/shared` 的 `stringWidth` 计算。标题先按可用宽度截断并保留完整版本号，breadcrumb 单行截断，workspace 在扣除 `workspace: ` 前缀后中部省略。64/40 列下标题+版本、breadcrumb、workspace、Gateway/Core 状态均保持单行。
- 启动失败重试时使用最后一次 launch 选择的 workspace 重新打开 MenuApp，不回退到原始 `args.sandbox`。
- MenuScreen 统一使用左右分栏：`>=80` 列左侧导航、右侧 preview；`64–79` 列单列并内联 detail；`<64` 列隐藏 detail。列表使用 OpenTUI 原生 `Select`（`▶` 选中、滚动指示、wrap、`Shift+↑/↓` 快移），替代手写 10 行窗口；单列仍把 detail 折进单行，窄屏隐藏 description。
- 右侧 preview、History 等长内容通过 `MenuScroll`（原生 `ScrollBox`）承载，滚轮可用；需要键盘翻页时再显式聚焦。
- Home 是命令甲板：`>=80` 列由 Session/Gateway/Configure/Backup/Quit **竖向卡片列表**独占导航，卡片占满宽度并显示完整 label + detail；隐藏原生 Select 与右侧 preview。`>=100` 显示 `tiny` ASCIIFont，80–99 显示普通 `ATOM NEO` 标题。`<80` 列隐藏卡片，保留含 Quit 的原生 Select 列表。顶部 MenuStatus 是 workspace/Core/Gateway 的唯一状态来源，dashboard 不重复 chip；卡片支持 ↑/↓/Enter、hover 与鼠标点击，仍走原有 Home 路由，不新增路由。`MenuScreen.brandTitle` 在 Home `>=80` 时关闭，标题只显示 `Home`，避免与 dashboard 品牌重复；`<80` 保持 `ATOM NEO · Home`。品牌与第一张卡片之间保留 2 行留白；卡片之间保留 1 行空白。`>=32` 行终端使用两行卡片（label + detail），24/26 行使用单行 `label · detail` 紧凑卡片，并通过 Home 专用的 27 行 shell 容纳正常高度布局。
- Configure 使用同一个 MenuScreen/预览逻辑。`W` 打开共享 WorkspacePicker；路径变化先显示 `Switch workspace? Unsaved Configure changes will be discarded.`。Confirm 更新 workspace 并重挂载 WizardApp/加载新 workspace，Cancel 保留原 workspace 与 wizard state；路径未变化直接关闭 Picker。
- 配置模式只有 embedded WizardApp；独立 `startWizard` 仅用于 first-run。
- `createMenuActions` 严格只读配置：`config.json` 缺失时 theme=edex、Gateway port=3000，不创建目录或文件。
- Workspace 仅当前进程有效：Home/Configure/Gateway 的 `W` 修改会规范化绝对路径并更新后续页面使用的 sandbox；不持久化，下次启动仍由 `--sandbox` / cwd 决定。取消不写配置。
- theme / Gateway port 是 MenuApp state；Wizard 保存/取消、端口编辑或 workspace 切换后通过 `refreshSettings()` 重新读取并渲染。
- Gateway 进程状态来自 supervisor/admin API；平台检查来自 Client `/diagnostics`。Check/Diagnostics 使用可滚动、可选择的 `<code>` 呈现完整事件流，不再截断 12 行。
- Core Stop、Gateway start/stop/reload/register/install、Backup Export/Import 在等待期间显示 spinner + 状态文本；没有真实进度时不伪造百分比。长任务仍可继续用 Esc/方向键操作，不冻结界面。
- 终端集成（能力检测、失败静默）：标题 `ATOM NEO · <page> · <workspace>`；任务 start/done/error 更新 OSC 7501 program status，确认层进入 blocked。所有状态报告与 clear 都带 `id: "atom"`，只清理 Atom 记录；长任务完成/失败、Backup 与 Core 停止触发 best-effort notification。
- 剪贴板：Home `C` 复制 workspace，History `C` 复制选中 sessionId，Gateway diagnostics/logs 与 diff 预览 `C` 复制当前文本；终端不支持 OSC 52 时显示 `Clipboard unavailable`，不影响 TUI。
- Core 离线时 History 显示不可用，提供 Start Server / Attach Server；不自行扫描 sandbox 伪造历史。

## 交互

- `↑/↓` 移动，`Enter` 打开/执行，`Esc` 返回上一级；Home Esc 打开 Quit 确认。Configure 的 Back/Esc 返回 Home：干净状态直接返回，dirty 状态显示 Discard 确认。
- `W` 仅在 Home、Configure 菜单页、Gateway clients/actions 生效；表单/输入框/确认框/密码框及忙碌 Gateway 操作中不响应。`W` 打开共享 WorkspacePicker。`W`/`C` 不区分 Shift（Shift+W / Shift+C 等价），Ctrl/Meta 组合不触发。
- WorkspacePicker 使用 `<input>` 预填当前 workspace，并列出 current / parent / `~` / 输入路径的直接子目录（最多 12 条）作为 `ScrollBox` 建议；输入过滤，`↑/↓` 选择，`Tab` 补全，`Enter` 使用选中项或输入路径，`Esc` 取消。相对路径相对**当前 workspace**解析，`~` 展开为 home。建议窗口按终端高度显示最多 6 行，选中项（含末尾 fzf 行）自动保持在可见窗口内；空间不足时隐藏建议列表，优先保证 error/footer/hint/底部边框不重叠。窄屏使用短标签（current / `../name` / `~` / `d00/`），宽屏保留完整路径。`width < 60` 时 footer 使用 `no fzf · type a path` / `Ctrl+F fzf`，hint 使用 `↑↓ · Tab · Enter · Esc`；宽屏保留完整文案。空输入提示 `Workspace path is required`。
- fzf 可用时显示 “Browse with fzf…” 并支持 `Ctrl+F`；不可用时隐藏该行，footer 显示 `fzf not installed · type a path or choose a suggestion`，手动输入始终可用。fzf exit 1/130 视为取消/无匹配，其他非零显示 stderr 摘要并停留 Picker；选中路径仍走 validate/normalize。
- Home `C` 复制 workspace；Gateway diagnostics/logs 与 diff 预览仍用 `C` 复制。
- `Del` 在 History 删除选中 session：先弹 `MenuConfirm`，取消不得调用删除 API；active 或 attached session 在 UI 与 Core 双重拒绝。
- `Ctrl+C`/`Ctrl+D` 退出；非 TTY 由 `startMenuApp` 明确报错，不静默降级。
- 错误内联显示，不退出菜单；取消/返回不写 config、`.env` 或 history。
- 当前项用原生 Select 的 `▶` 标记；超过视口时由 Select 自身滚动并显示滚动指示，选中项始终可见；列表空状态明确显示。

## Gateway 入口

- Home → Gateway 直接进入 `GatewayModal`，`Esc` 返回 Home。
- Configure → Gateway 直接进入同一 `GatewayModal`，`Esc` 返回 Configure。
- Gateway clients/actions 中按 `W` 打开 WorkspacePicker；路径变化后更新 workspace 并重挂载 `GatewayModal`，重新加载 clients/status。忙碌操作和表单视图不响应 `W`。
- Configure 内嵌的 GatewayModal 属于 wizard 表单视图，不响应 `W`；只有 Home/Configure 菜单页、顶级 Gateway 或 `atom config gateway` 的 clients+actions 响应。
- 已删除 `WorkspaceGate` / Change workspace / Gateway 内 Workspace 输入。
- Configure 由 embedded WizardApp 承载；Providers/Profiles/Decisions/Gateway 保存或取消后回到同一 Configure。Theme 中移动仅更新 Preview，Enter 才应用为 Current 并停留 Theme；Esc 返回 Configure，Save 才写入 `config.json`。
- Configure → Save 在写入前显示白名单 unified diff（`<diff>`）；无可见变化时直接写入，Cancel 返回 Configure 且不写盘。确认后提交 `config.json` / `.env`，停留 Configure 并显示 `Saved`；Back/Esc 无未保存修改时直接返回 Home；有未保存修改时显示 `DISCARD UNSAVED CHANGES?`，Cancel 保留、Discard 返回 Home。保存使用**预览时的 config.json 快照**；预览后对 config.json 的外部修改会被快照覆盖/丢弃，需要重新预览才能包含这些修改。Diff 只包含 theme、providerProfiles、providers 的 apiKeyEnv/models/thinking/baseUrl/contextLimit、decisionMode、gateway.port、gateway.clients（id/source/stdio）、transport.maxOutputTokens；baseUrl 去掉凭据/query/hash，`.env` 只显示 key 名。
- `GatewayModal` / `GatewayInstanceForm` 与 `atom gateway` CLI actions 复用，不复制表单。
- Gateway 端口保存只校验 1–65535 并在原 config 上合并；损坏的 `config.json` 返回内联错误，不崩溃渲染器。
- 安装/加载/保存不自动 start；Register/Start 需显式操作。

## Session / History / Core Server

- New Chat / Continue Chat：关闭 MenuApp，复用现有 `runApp` TUI 启动路径。
- 新 TUI attach 前 Core 会以 strict 模式重新读取 `config.json` 与 runtime overlay，因此 `atom config` 保存的 theme/provider/model 对新进入的 TUI 生效；缺失/损坏只 warn 并沿用旧配置，不会创建或重写文件。已运行 TUI 不热更新，需重新进入或使用 `/settings`。`.env` Key 修改仍需重启 Core。
- 启动失败（端口占用、缺 provider、Attach 404 等）打印错误并重新打开 MenuApp，可继续重试；不直接退出进程。
- History：`GET /api/sessions` 读取 sessionId、时间、状态、`active`、`attached`；打开指定 session 复用 TUI attach；删除走 `DELETE /api/sessions/:id`。
- `GET /api/sessions`、`GET/DELETE /api/sessions/:id` 需要 admin token（菜单使用 Core runtime token）。
- `active` 表示持有任务 lease；`attached` 由 WS open/TUI 连接持有引用，WS close/TUI 退出释放。HTTP attach 只准备 session，不永久标记；attach 持久化失败不留下 attached。
- 只有 attached 引用计数归零后，sweep/evict/delete 才恢复；`active || attached` 都返回 409，避免跨菜单删除正在使用或可恢复的 session。
- 第一版 History 使用 sessionId 短形式，不新增 title 数据库迁移。
- Core Server：
  - Start Server：使用当前 boot 端口（默认 3100）显式启动 Core 前台入口；Core 已在线时拒绝并提示 “Core already running; use Attach Server.”，不会再次绑定端口；
  - Stop Server：`POST /api/admin/shutdown`，本机 admin token，先响应再优雅关闭；菜单轮询 offline 状态后刷新；
  - Attach Server：使用 Core runtime 凭据进入 TUI。

## Backup

- Export：输出路径可选；非空密码使用遮罩、至少 8 位并二次确认；空密码必须确认“生成明文归档，包含 API Key”。
- Import：归档路径、`.env` merge/replace、覆盖确认；先检查归档信封，只有加密归档才询问密码。
- 取消不写归档/config/.env；导入仍由现有原子写入与备份文件机制保护。

## 旧入口说明

- plain menu bootstrap 文件（`menu`、`menu-flow`、`menu-history`）及交互测试已移除。
- 不再维护 `~/.config/atom/menu_history.json` 作为菜单参数来源；新 MenuApp 的初始 workspace 由当前 sandbox、显式 `--sandbox` 或 cwd 决定，运行期 `W` 修改不持久化。
- `atom export` / `atom import` 直接命令保留；MenuApp Backup 复用同一底层实现。

## 验证

- `bun test src/packages/config-tui/src/menu`
- `bun test src/bootstrap/cli.test.ts`
- `bun test src/packages/core/src/http-router.test.ts src/packages/core/src/session`
- PTY：`ATOM_RUN_STARTUP_VALIDATION=1 bun test src/bootstrap/startup.integration.test.ts`
- `bun run typecheck`、`typecheck:node`、`docs:check`、`git diff --check`

## 相关文档

- [first-run-wizard.md](./first-run-wizard.md)
- [configuration.md](./configuration.md)
- [bootstrap.md](../overview/bootstrap.md)
- [Gateway](../communication/gateway.md)
