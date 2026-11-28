# config-tui

统一 MenuApp 与配置向导 UI（OpenTUI）。由 `atom menu` / `atom config` / `atom config gateway` 启动，首次运行使用 `--wizard`；MenuApp 的 Configure 以 embedded 模式复用 `WizardApp`，无独立 Advanced 页面。

## 模块

| 路径 | 职责 |
|---|---|
| `src/app.tsx` | 创建 Wizard renderer；注入 `GatewayInstanceActions`；首次运行取消与退出 |
| `src/menu/menu-app.tsx` | 统一 OpenTUI MenuApp；Home/Session/Gateway/Configure/Backup 路由、workspace、theme 与 Gateway port state |
| `src/menu/menu-routes.ts` | 路由类型；无 config 的 `config gateway` 重定向到 Configure |
| `src/menu/menu-home.tsx` / `home-dashboard.tsx` | Home 菜单与命令甲板：ASCIIFont、竖向快捷卡片；`>=80` 卡片独占导航，`<80` 原生 Select |
| `src/menu/menu-frame.tsx` | 响应式左右分栏、preview、原生列表/状态头、路径省略、表单/secret/确认通用 UI |
| `src/menu/menu-select.tsx` / `menu-scroll.tsx` | 原生 OpenTUI Select / ScrollBox 唯一封装点 |
| `src/menu/config-diff.ts` / `menu-diff.tsx` | 白名单 config/`.env` key diff 与 Save/Import 预览确认 |
| `src/menu/configure-view.tsx` | 扁平 Configure、左导航/右详情、wizard 菜单项与 `describeSelection` |
| `src/menu/menu-types.ts` | `MenuActions` / `SessionSummary` / `MenuLaunch` 注入契约 |
| WorkspacePicker | Input + ScrollBox autocomplete；Home / Configure 菜单 / Gateway clients+actions 的 `W` 修改当前进程 workspace；fzf 可选，缺失时本地建议/手动输入 fallback；不持久化 |
| `src/menu/session-view.tsx` / `history-view.tsx` / `core-server-view.tsx` | Session、History（删除确认/attached 保护）、Core Server |
| `src/menu/backup-view.tsx` | Export/Import 表单；遮罩密码、短密码拒绝、明文警告；Import 在 apply 前显示 config/`.env` key diff；复用 bootstrap backup actions |
| `src/menu/start-menu-app.tsx` | MenuApp renderer 生命周期与非 TTY 错误 |
| `src/wizard-logic.ts` | 配置文件读写、字段校验等纯逻辑入口 |
| `src/components/WizardApp.tsx` | reducer 编排、视图组合、保存流程 |
| `src/wizard/wizard-*` | wizard 状态、reducer、预填、编辑草稿 |
| `src/components/ProvidersModal.tsx` | Provider 列表；embedded 模式使用 MenuScreen 分栏、右侧详情与 Add Provider 覆盖层 |
| `src/components/ApiKeyModal.tsx` | API Key 输入（只写入 `.env`） |
| `src/components/ModelsModal.tsx` | 模型、provider 类型、端点、thinking/contextLimit |
| `src/components/ProfilesModal.tsx` | 三档模型映射 |
| `src/components/DecisionsModal.tsx` | 判定模式与 Fast 模型 |
| `src/components/ThemeModal.tsx` | 主题选择 |
| `src/components/ProjectModal.tsx` | 项目描述（first-run）；用 `<markdown>` 预览写入 AGENTS.md 的段落 |
| `src/components/ConfirmModal.tsx` | 保存前确认 |
| `src/components/GatewayModal.tsx` | Gateway 实例列表、config-only 合并、supervisor 状态、诊断（可滚动 `<code>`）、start/stop/reload/register 长任务 spinner、install/load/pack、端口与编辑入口 |
| `src/components/GatewayInstanceForm.tsx` | `manifest.config` 驱动实例表单；编辑态保留已配置 secret |
| `src/components/SecretFieldInput.tsx` | 固定宽度 `••••••` 的单行 secret 输入；原始值只存在组件状态 |
| `src/gateway-instance-form.ts` | 表单字段/默认值/enum/secret 切分的纯逻辑 |
| `src/gateway-status.ts` | `listInstances` + supervisor 状态合并、admin API 状态/诊断/动作、`upsertInstance` 保存；config-only 标记 `configured/unregistered` |
| `src/modal/` | 固定 `chrome="bordered"` 的 Modal 包装 |
| `src/wizard/wizard-views` | 各视图的 props 装配，含 sandbox 与 CLI actions |

## 边界

- Gateway 进程状态只来自 supervisor/admin API；config-only 条目的 `registered:false` / `state:"unregistered"` 只表示配置存在，不是进程状态。平台检查只来自 Client `/diagnostics`，UI 不另建状态源。
- secret 永不渲染、不写日志/历史；列表只显示固定遮罩和字段名。
- Gateway 编辑保存走 `@atom-neo/shared` 的 `upsertInstance`，不直接写 `config.json`。
- install/load/pack 通过注入的 `GatewayInstanceActions` 复用 CLI handler，保持 cwd 与 file-lock 语义；`describe(id)` 读取目录/registry manifest 供 config-only 编辑，避免本包依赖 gateway。
- 本包不依赖 `@atom-neo/gateway`；只使用 shared 与 tui-kit。MenuApp 的动作通过 `MenuActions` 注入，不导入 bootstrap。
- MenuApp 与 WizardApp/GatewayModal 采用路由级复用；不复制 provider/model/theme/Gateway/backup 实现。
- `src/renderer-lifecycle.ts` 统一 MenuApp 与独立 Wizard 的 renderer 关闭/stream lease 等待；OpenTUI 尚未公开 native close promise，因此私有字段桥接只保留在该文件。
- 终端集成通过 `@atom-neo/tui-kit` 的 `useTerminalIntegration`：标题、program status、notification、OSC52 复制；所有调用 capability-safe，失败静默。

## 测试

```bash
bun test src/packages/config-tui/src
bun run --cwd src/packages/config-tui typecheck
```

重点：`menu/menu-app.test.tsx`（路由、theme/port 刷新、失败反馈、Home/Configure/Gateway 的 W workspace、Wizard 返回与内部 Gateway 入口、Home 甲板 100/64/40、Save diff/取消/无变化、Configure Back 干净直回/Dirty Discard、64/40 列顶栏与深路径 breadcrumb）、`menu/menu-views.test.tsx`（长列表滚动、路径省略、History 删除确认键盘隔离/attached 保护、Core 启停）、`menu/workspace-picker.test.tsx`（Autocomplete、可见窗口、Tab/Enter/Esc、fzf fallback/exit/mock、布局）、`menu/menu-select.test.tsx` / `menu-scroll.test.tsx`（原生选择/滚动键盘）、`menu/menu-frame.test.ts`（`menuContentWidth` / `truncateByWidth` / `truncateMiddle` 的显示宽度、CJK、emoji、组合字符）、`menu/config-diff.test.ts`（白名单字段、env key-only、secret 不出现）、`menu/configure-view.test.tsx`（扁平 Configure 菜单）、`components/wizard-chrome.test.tsx`（Confirm/ApiKey/Models/Project chrome）、`menu/backup-view.test.tsx`（遮罩密码、短密码、明文警告、加密导入、Import diff/取消）、`gateway-instance-form.test.ts`（secret 遮罩/编辑/提交）、`gateway-status.test.ts`（admin 请求/诊断/保存）、`components/GatewayModal.test.tsx`（离线/列表/操作/重载错误/编辑）。
