# Atom Neo — Workspace 快捷键统一修改关系图

> 项目：`atom_neo`
> 日期：2026-11-26
> 开发目标：`workspace_shortcut`
> 状态：**已实施（2026-11-26）**。
>
> 计划见 [plan](./atom_neo_2026-11-26_workspace_shortcut_plan.md)；
> 文件与代码见 [code_and_file](./atom_neo_2026-11-26_workspace_shortcut_code_and_file.md)。

---

## 1. 单一 Workspace 状态

```text
┌──────────────────────────────────────────────┐
│ MenuApp                                      │
│  workspace: string                           │
│  workspacePrompt?: home|configure|gateway    │
│  pendingWorkspace?: string                   │
│                                              │
│  actions.setWorkspace / refreshSettings      │
└───────────────┬──────────────────────────────┘
                │ props / callbacks
    ┌───────────┼────────────┬──────────────┐
    ▼           ▼            ▼              ▼
  Home      Configure     Gateway        Session/Backup
  W 可改     W 可改        W 可改         只读
```

规则：

- Workspace 只有一个 state 源：MenuApp
- 页面只读取 workspace
- 只有 Home/Configure/Gateway 触发修改
- 修改不持久化，下次启动仍由 `--sandbox` / cwd 决定

---

## 2. 路由

### 当前

```text
Home
 ├─ Gateway
 │   └─ WorkspaceGate
 │       ├─ Continue → GatewayModal
 │       └─ Change workspace → workspace route
 ├─ Configure
 │   └─ Workspace path / Advanced
 └─ ...
```

### 目标

```text
Home
 ├─ Gateway → GatewayModal
 │              └─ W → Workspace Prompt
 ├─ Configure
 │   ├─ Providers / Profiles / Decisions / Theme / Gateway / Save
 │   └─ W → Workspace Prompt
 ├─ Session / Backup / History / Core → 只读
 └─ W → Workspace Prompt
```

删除：

```text
gateway-shortcut
workspace route
WorkspaceGate
Change workspace
Configure → Workspace path
```

---

## 3. Workspace Prompt 数据流

```text
W key
  │
  ▼
MenuApp.requestWorkspace(from)
  │
  ▼
MenuPrompt
  │ Enter
  ▼
validateWorkspace(path)
  │
  ├─ invalid ──► inline error
  ├─ same ─────► close
  └─ different
        │
        ├─ from=home/gateway
        │     └─ applyWorkspace(path)
        │
        └─ from=configure
              └─ pendingWorkspace = path
                    │
                    ├─ Cancel ──► close, keep state
                    └─ Confirm
                          └─ applyWorkspace(path)
```

`applyWorkspace`：

```text
actions.setWorkspace(path)
  → refreshSettings()
  → setTheme / setGatewayPort
  → setWorkspace
  → refreshStatuses()
  → notice "Workspace changed"
  → Configure/WizardApp key remount
  → GatewayModal key remount
```

---

## 4. W 的键盘隔离

```text
Page/View                     W 行为
------------------------------------------------
Home shell                    open prompt
Configure menu view           open prompt
Gateway clients/actions       open prompt
Gateway port/install/edit     type text (no shortcut)
Configure providers/theme     type text (no shortcut)
Prompt/Confirm/Modal          type text (no shortcut)
Session/Backup/History        no shortcut
Busy Gateway operation        no shortcut
```

实现：

- Home/ConfigureView/GatewayModal 各自在 shell 视图注册 `useKeyboard`
- 不是在 MenuApp 全局注册，避免表单输入冲突
- prompt 打开时，底层 `suspended` / 不响应 W

---

## 5. Configure 未保存状态

```text
ConfigureView (wizard menu)
  │ W
  ▼
Workspace Prompt
  │ path changed
  ▼
MenuConfirm
  │
  ├─ Cancel
  │    └─ workspace unchanged
  │       wizard state unchanged
  │
  └─ Confirm
       └─ workspace changed
          WizardApp key changes
          wizard state discarded and reloaded
```

---

## 6. Gateway 切换

```text
GatewayModal (clients/actions)
  │ W
  ▼
Workspace Prompt
  │ changed
  ▼
MenuApp.applyWorkspace
  │
  ▼
GatewayModal key={workspace}
  │
  ▼
useEffect([sandbox, gatewayActions])
  │
  ▼
fetchGatewayInstances(new workspace)
```

- busy（start/stop/reload/install）时 W 不响应
- edit/port/install/check/logs 表单内 W 作为普通字符

---

## 7. CLI

```text
atom menu
  → Home
  → W workspace

atom config
  → Configure
  → W workspace

atom config gateway
  ├─ hasConfig → GatewayModal
  │                └─ W workspace
  └─ noConfig  → Configure + notice
                   └─ W workspace
```

`atom gateway ...`（CLI 管理命令）不进入 TUI，不响应 W。

---

## 8. 阶段 DAG

```text
W1 shared prompt + Home
  │
  ├──────────────┐
  ▼              ▼
W2 Configure   W3 Gateway + route cleanup
  │              │
  └──────┬───────┘
         ▼
W4 no-config notice + docs/PTY
```

---

## 9. 风险热区

| 区域 | 风险 | 缓解 |
|---|---|---|
| W 与表单输入 | 输入 provider 名时误触 | 只在 shell 视图注册；prompt suspended |
| Configure 重挂载 | 丢失未保存状态 | 明确确认后丢弃 |
| Gateway 重挂载 | 进行中操作丢失 | busy 时禁用 W |
| 路由删除 | 旧 gateway-shortcut/workspace 引用残留 | rg + PTY |
| Workspace 不持久化 | 用户误以为会记住 | Top bar/文档明确“当前进程” |
| CLI 无 config | 旧 Workspace 输入行为移除 | Configure + notice 测试 |


---

## 10. WorkspacePicker / fzf 数据流

```text
W
  ▼
WorkspacePicker
  ├─ Input value（相对路径基于当前 workspace）
  ├─ readdir(current/typed dir)
  ├─ suggestions: current/parent/home/children/fzf
  ├─ windowStart + maxVisible（最多 6 行；空间不足隐藏列表）
  ├─ 窄屏短标签 / 宽屏完整路径
  └─ keyboard ↑/↓/Tab/Enter/Esc
        │
        ├─ Enter valid path
        │     └─ validate → apply/confirm
        │
        └─ Ctrl+F / Browse
              └─ renderer.suspend()
                    └─ fzf --walker=dir
                          ├─ selected → resume → validate → apply/confirm
                          └─ cancel/error → resume → Picker
```

Fallback:

```text
fzf missing (fzfPath=null / Bun.which miss)
  → hide fzf row
  → footer: fzf not installed · type a path or choose a suggestion
  → Input + local directory suggestions
  → manual path Enter
```

注入 `browse` 时不调用 renderer.suspend/spawn fzf；仅测试 seam。真实 fzf 路径始终 `suspend → spawn → resume`。
