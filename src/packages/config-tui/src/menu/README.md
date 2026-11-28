# MenuApp

OpenTUI 的 menu/config 统一入口，由 `atom menu`、`atom config`、`atom config gateway` 启动。

## 路由

| 路由 | 说明 |
|---|---|
| Home | Session / Gateway / Configure / Backup / Quit |
| Session | New/Continue Chat、History、Core Server |
| History | 读取 Core `GET /api/sessions`；打开/删除 |
| Core Server | Start / Stop（受控 shutdown）/ Attach |
| Gateway | 直接进入现有 `GatewayModal`；clients/actions 中 `W` 修改 workspace |
| Configure | Providers & Models / Model Profiles / Decisions / Theme / Gateway / Save / Back（embedded `WizardApp`）；菜单页 `W` 修改 workspace；Back/Esc 干净直回 Home，dirty 显示 Discard 确认 |
| Backup | Export / Import 表单，复用 `bootstrap/backup` |
| WorkspacePicker | `W` 打开；Input + ScrollBox Autocomplete，fzf 可选/fallback；路径相同关闭，不同则按页面规则切换；仅当前进程有效 |

## 组件

- `menu-select.tsx`：OpenTUI 原生 `<select>` 封装；菜单列表、Gateway clients/actions 共用。
- `menu-scroll.tsx`：OpenTUI 原生 `<scrollbox>` 封装；preview、日志、diff 等长内容共用。
- `menu-frame.tsx`：统一 Modal/状态栏/列表/预览；不再维护手写 10 行窗口。`Spinner` 用于 Core stop、Gateway action、Backup export/import 等无真实百分比的等待。
- Gateway diagnostics/logs 使用可滚动、可选择的 `<code>`；ProjectModal 使用 `<markdown>` 预览 AGENTS.md 段落。
- 终端集成：MenuApp 设置 `ATOM NEO · <page> · <workspace>` 标题与 program status；长任务发 best-effort notification；Home/History/diagnostics/diff 支持 `C` 复制，能力缺失时静默降级。
- `home-dashboard.tsx`：Home 品牌字与 Session/Gateway/Configure/Backup/Quit **竖向卡片**；卡片之间 1 行空白，正常高度 label + detail 两行，24/26 行单行紧凑。`>=80` 列卡片独占导航（↑/↓/Enter、hover、click），`<80` 列回到原生 Select。顶部 MenuStatus 是唯一状态来源，dashboard 不重复 chip。
- `config-diff.ts`：白名单 config/`.env` key unified diff；baseUrl 脱敏，诊断复制使用 `redactDiagnosticText`。`menu-diff.tsx` 是 Configure Save 与 Backup Import 共用的确认预览。Save 使用预览快照；Import 使用 `previewId` 并在 apply 前复核归档/目标。
- `menu-commit` 相关的纯合并逻辑位于 `wizard/wizard-commit.ts` 的 `buildConfigUpdate`，预览与实际写入共用同一规则。

## 边界

- 单一 workspace，顶部显示 workspace / Gateway / Core 状态。
- 不复制 GatewayModal、GatewayInstanceForm、config wizard 或备份实现。
- 所有启停、安装、保存均为显式操作。
- Token/Secret 不进入菜单历史、日志或 UI。
- 非 TTY 由 `startMenuApp` 明确报错。
- `MenuActions` 由 bootstrap 注入，config-tui 不导入 bootstrap。

## 测试

- `menu-app.test.tsx`：Home、Home/Configure/Gateway 的 W workspace、扁平 Configure、embedded Wizard、Save、Back 干净直回/Dirty Discard、切换确认/取消、failure/Quit、100/64/40 顶栏。
- `workspace-picker.test.tsx`：输入过滤、↑/↓/Tab/Enter/Esc、子目录/父目录/home、12 子目录可见窗口、隐藏列表输入隔离、窄屏短标签/footer、fzfPath=null fallback、fzf exit 1/130/2、注入 browse 的选中/取消/错误、40/100 列布局。
- `menu-select.test.tsx`：原生 Select 的方向键、wrap、`Shift+↑/↓`、description 开关与空态。
- `menu-scroll.test.tsx`：PageUp/PageDown/Home/End 与 sticky bottom。
- `config-diff.test.ts`：白名单字段、env key-only、无变化空 diff、secret 不出现。
- `menu-views.test.tsx`：长列表滚动、长路径省略、History 删除确认键盘隔离/attached 保护、Core Server start/stop/attach。
- `configure-view.test.tsx`：扁平 Configure 的 `buildMenuItems` / `describeSelection`。
- `menu-frame.test.ts`：`menuContentWidth` / `truncateByWidth` / `truncateMiddle` 的显示宽度、CJK、emoji、组合字符与中部省略。
- `backup-view.test.tsx`：遮罩密码、短密码拒绝、明文警告、加密导入与取消。
