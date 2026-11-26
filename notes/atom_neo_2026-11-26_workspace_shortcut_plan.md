# Atom Neo — Workspace 快捷键统一修改计划

> 项目：`atom_neo`
> 日期：2026-11-26
> 开发目标：`workspace_shortcut`
> 状态：**已实施（2026-11-26）**。
>
> 关联：
> - [现有 Menu/Config 计划](../docs/subsystems/atom_neo_2026-11-20_menu_config_visual_unification_plan.md)
> - 文件与代码见 [code_and_file](./atom_neo_2026-11-26_workspace_shortcut_code_and_file.md)
> - 关系图见 [graph](./atom_neo_2026-11-26_workspace_shortcut_graph.md)

---

## 1. 背景

当前 Workspace 有多个修改入口：

- Configure → Workspace path
- 顶级 Gateway → WorkspaceGate → Change workspace
- `atom config gateway` 无 config → Workspace prompt

这些入口产生多套状态、覆盖层和确认逻辑，且 Workspace 不是单一来源。

目标：

- Workspace 作为 MenuApp 单一全局状态
- 只在 TUI 的 Home / Configure / Gateway 通过 `W` 修改
- 删除 Configure 与 Gateway 的 Workspace 菜单项/确认页
- `W` 修改仅当前进程有效，不跨进程持久化

---

## 2. 已确认决策

| 决策 | 选择 |
|---|---|
| 快捷键 | `W` |
| 生效范围 | Home / Configure / Gateway |
| 不生效 | Session / Backup / History / Core Server、表单输入、密码框、确认框、忙碌操作 |
| Configure 有未保存修改 | 弹出确认；Confirm 丢弃并重载，Cancel 保留 |
| Gateway | W 修改后重挂载 GatewayModal，返回 clients 主视图 |
| 顶级 Gateway | 直接进入 GatewayModal，不再 WorkspaceGate |
| `atom config gateway` 无 config | 进入 Configure，并提示没有 config.json |
| Workspace 持久化 | 仅当前进程；下次启动仍由 `--sandbox` / cwd 决定 |
| CLI `atom gateway ...` | 非 TUI，不响应 W |

---

## 3. Home 行为

```text
workspace: /Volumes/Projects/atom_neo
W workspace
```

按 `W`：

- 打开共享 Workspace Prompt
- 路径相同：关闭，不重载
- 路径不同：校验 → 更新全局 workspace → 刷新 theme/gatewayPort/status → 停留 Home
- 无未保存 Configure 状态，不需要确认

---

## 4. Configure 行为

Configure 菜单不包含 `Workspace path`。

底部提示：

```text
↑/↓ move · Enter open · W workspace · Esc back
```

按 `W`：

- 打开共享 Workspace Prompt
- 路径相同：关闭
- 路径不同且有未保存修改：
  - `Switch workspace? Unsaved Configure changes will be discarded.`
  - Cancel：保留当前 workspace 与 wizard state
  - Confirm：更新 workspace，`WizardApp` 重新挂载，加载新 workspace
- 路径不同且无修改：直接切换

只有 Configure 的菜单页响应 W；Providers/Theme/Profiles/Decisions/Gateway 表单内不响应。

---

## 5. Gateway 行为

GatewayModal 的 clients/actions 主视图响应 `W`。

按 `W`：

- 打开共享 Workspace Prompt
- 路径相同：关闭
- 路径不同：更新 workspace，重挂载 GatewayModal，重新加载 clients/status
- Gateway 正在 start/stop/reload/install 等忙碌操作时禁用 W
- 表单/诊断视图不响应 W

删除：

```text
WorkspaceGate
Change workspace
Gateway 内的 Workspace 输入
```

顶级 Gateway：

```text
Home → Gateway → GatewayModal
```

`atom config gateway`：

```text
有 config → GatewayModal
无 config → Configure + “No config.json in <workspace>” 提示
```

---

## 6. 路由与清理

删除：

```ts
{ name: "gateway-shortcut" }
{ name: "workspace"; after: ... }
```

调整：

```ts
{ name: "gateway-real"; back: "home" | "configure" }
```

删除文件/组件：

- `menu/workspace-gate.tsx`
- WorkspaceGate 相关测试
- `WizardChrome.onWorkspace`（替换为 `onWorkspaceRequested`）
- Configure 的 Workspace 菜单项与覆盖层（共享 Prompt 保留）

---

## 7. 分期

### W1 — 共享 Workspace Prompt + Home

- MenuApp 统一 `workspacePrompt` / `pendingWorkspace`
- Home `W`
- 校验、刷新、notice
- 输入期间底层键盘隔离

### W2 — Configure

- ConfigureView `W`（仅菜单页）
- WizardChrome `onWorkspaceRequested`
- 未保存修改确认后丢弃
- 切换后 WizardApp key 重挂载

### W3 — Gateway + 路由清理

- GatewayModal `W`（clients/actions，非 busy）
- 删除 WorkspaceGate / gateway-shortcut / workspace 路由
- Home Gateway 直接 gateway-real back home
- `atom config gateway` 直接 gateway-real back configure

### W4 — 无 config 提示 + 文档/测试

- `atom config gateway` 无 config → Configure + notice
- CLI/help/docs/notes
- PTY 100/64/40、W 路径、确认丢弃、输入隔离

---

## 8. 验收

- `W` 只在 Home/Configure/Gateway 主视图生效
- 表单中输入 W 不触发 workspace
- Configure 未保存修改 Confirm 丢弃；Cancel 保留
- Gateway 切换后 clients 使用新 workspace
- 顶级 Gateway 无 WorkspaceGate
- `atom config gateway` 无 config 进入 Configure 并提示
- Workspace 不持久化
- 全量测试、PTY、typecheck、docs:check 通过

---

## 9. Workspace Autocomplete 与 fzf fallback（2026-11-26 追加）

OpenTUI 0.8.4 没有内置 Autocomplete/Combobox；W 不再使用 `<select>`，改为：

```text
WorkspacePicker
  ├─ <input>            路径输入与过滤（预填当前 workspace，自动聚焦）
  ├─ <scrollbox>        目录建议
  └─ SelectableRow      当前路径 / 父目录 / home / 子目录 / fzf
```

最终签名：`{ current, validateWorkspace, onSubmit, onCancel, fzfPath?, browse? }`；`fzfPath=undefined` 检测 `Bun.which("fzf")`，`null` 强制本地 fallback，`browse` 为测试注入 seam。绝不使用 `<select>`。

### 交互

- W 打开 WorkspacePicker，输入框预填当前 workspace
- 输入时过滤当前目录的直接子目录；相对路径相对当前 workspace 解析，`~` 展开为 home
- ↑/↓ 选择建议；Tab 补全；Enter 使用；Esc 取消；空输入显示 `Workspace path is required`
- 建议窗口按终端高度最多 6 行，选中项（含末尾 fzf 行）自动保持在可见窗口内；空间不足时隐藏建议列表，优先保证 error/footer/hint/border
- 窄屏（contentWidth < 64）使用短标签：current / ../name / ~ / d00/；宽屏保留完整路径
- `width < 60` 使用短 footer/hint：`no fzf · type a path` / `Ctrl+F fzf`、`↑↓ · Tab · Enter · Esc`；宽屏保留完整文案
- 建议列表隐藏时 ↑/↓/Tab 不改变选择，Enter 只按输入框内容校验
- fzf 可用：Ctrl+F 或选择 “Browse with fzf…” 启动
- fzf 不可用：隐藏/禁用该行，保留输入 + 本地目录建议作为 fallback
- fzf 取消/失败：exit 1/130 为取消/无匹配，回 Picker 不修改；其他非零显示 stderr 摘要并停留 Picker
- fzf 选中路径仍走 validateWorkspace / normalizeWorkspace
- Configure 仍弹未保存确认

### fzf 调用

```text
renderer.suspend()
  → fzf --walker=dir,follow,hidden
        --walker-root=<当前目录/父目录>
        --walker-skip=node_modules,.git,Library,Applications
        --height=~70% --layout=reverse --border
  → 读取 stdout
  → renderer.resume()
```

### Fallback

- fzf 不在 PATH：只使用 Input + 本地目录建议 + 手动输入
- fzf 执行失败：显示错误，停留 Picker
- 不把 fzf 打包进 Atom；不因 fzf 缺失阻塞 Workspace 修改

### 测试

- 输入过滤、↑/↓、Tab、Enter、Esc
- 子目录/父目录/home 建议
- fzf 不存在 fallback
- fzf 取消/失败
- Configure 确认
- PTY 100/64/40

---

## 10. 实施结果（2026-11-26）

- W1–W4 已实施；`WorkspaceGate`、`gateway-shortcut`、`workspace` 路由、Configure 的 Workspace 菜单项与旧覆盖层已删除。
- Home / Configure 菜单页 / Gateway clients+actions 的 `W` 共用 MenuApp 的 WorkspacePicker；Configure 切换前确认，Gateway 切换后重挂载。
- `atom config gateway` 无 config → Configure + `No config.json in <workspace>. Configure it first.`。
- Workspace 仅当前进程有效；不新增持久化文件。
- WorkspacePicker 使用 Input + ScrollBox autocomplete；fzf 可选，`fzfPath=null` 时隐藏 fzf 行并显示本地 fallback hint。
- 测试：config-tui/tui-kit、全量 `bun test`、PTY 27、typecheck/typecheck:node/docs:check 均通过。
