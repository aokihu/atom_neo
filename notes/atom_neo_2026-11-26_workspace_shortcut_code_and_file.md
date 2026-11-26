# Atom Neo — Workspace 快捷键统一修改文件与代码

> 项目：`atom_neo`
> 日期：2026-11-26
> 开发目标：`workspace_shortcut`
> 状态：**已实施（2026-11-26）**。
>
> 计划见 [plan](./atom_neo_2026-11-26_workspace_shortcut_plan.md)；
> 关系图见 [graph](./atom_neo_2026-11-26_workspace_shortcut_graph.md)。

---

## 1. 文件影响面

| 文件 | 动作 | 说明 |
|---|---|---|
| `src/packages/config-tui/src/menu/menu-app.tsx` | 修改 | 统一 workspace prompt/confirm；删除 WorkspaceGate/workspace 路由；W 协调 |
| `src/packages/config-tui/src/menu/workspace-picker.tsx` | 新建 | Input + ScrollBox 自动补全 + fzf/fallback |
| `src/packages/config-tui/src/menu/workspace-picker.test.tsx` | 新建 | 过滤/键盘/fallback/fzf mock |
| `src/packages/config-tui/src/menu/menu-routes.ts` | 修改 | 删除 gateway-shortcut/workspace；gateway-real back home/configure；无 config 路由 |
| `src/packages/config-tui/src/menu/menu-home.tsx` | 修改 | `W` 触发 onWorkspace；suspended 时不响应 |
| `src/packages/config-tui/src/menu/home-dashboard.tsx` | 修改 | hint 增加 `W workspace`（不新增卡片） |
| `src/packages/config-tui/src/menu/configure-view.tsx` | 修改 | 菜单页 `W`；hint；onWorkspaceRequested；删除 Workspace item |
| `src/packages/config-tui/src/components/WizardApp.tsx` | 修改 | `WizardChrome.onWorkspaceRequested`；切换后 key 重挂载 |
| `src/packages/config-tui/src/components/GatewayModal.tsx` | 修改 | clients/actions `W`；busy/表单视图禁用；onWorkspaceRequested |
| `src/packages/config-tui/src/menu/workspace-gate.tsx` | 删除 | 不再需要 WorkspaceGate |
| `src/packages/config-tui/src/menu/menu-types.ts` | 修改 | WizardChrome/相关类型；保留 normalize/setWorkspace |
| `src/bootstrap/startup.integration.test.ts` | 修改 | Gateway 直连、config gateway 无 config、W PTY |
| `src/packages/config-tui/src/menu/menu-app.test.tsx` | 修改 | W 路径、确认、输入隔离、Gateway 直连 |
| `src/packages/config-tui/src/menu/menu-views.test.tsx` | 修改 | 删除 WorkspaceGate，补 W |
| `docs/subsystems/startup-menu.md` | 修改 | W 规则、Gateway 直连、无 config |
| `docs/subsystems/first-run-wizard.md` | 修改 | Configure 不再修改 workspace |
| `docs/subsystems/configuration.md` | 修改 | Workspace 运行期语义 |
| `notes/atom_neo_2026-11-24_opentui_visual_enhancement_*` | 修改 | 更新 Home/Configure/Gateway 交互 |
| `src/packages/config-tui/README.md` | 修改 | 新文件/测试清单 |
| `src/packages/config-tui/src/menu/README.md` | 修改 | 删除 workspace-gate，说明 W |

不新增：
- 不新增全局状态文件
- 不新增持久化
- 不复制 WorkspacePrompt
- 不改 Gateway/Backup/Core 后端

---

## 2. 核心状态

### 2.1 MenuApp

```tsx
type WorkspacePromptFrom = "home" | "configure" | "gateway";

const [workspacePrompt, setWorkspacePrompt] = useState<WorkspacePromptFrom>();
const [pendingWorkspace, setPendingWorkspace] = useState<string>();
const [workspaceError, setWorkspaceError] = useState("");

const requestWorkspace = (from: WorkspacePromptFrom) => {
  setWorkspaceError("");
  setWorkspacePrompt(from);
};

const applyWorkspace = (path: string) => {
  actions.setWorkspace(path);
  const settings = actions.refreshSettings();
  setWorkspace(path);
  setTheme(settings.theme);
  setGatewayPort(settings.gatewayPort);
  setError("");
  setNotice("Workspace changed");
  setPendingWorkspace(undefined);
  setWorkspacePrompt(undefined);
  void refreshStatuses();
};
```

规则：

- `workspacePrompt` 是唯一 overlay 状态
- Configure：validate 后若路径不同，先 `setPendingWorkspace(target)`，由确认层决定 apply/cancel
- Home/Gateway：validate 后直接 apply
- `setWorkspace` 返回规范化路径；使用该路径，不重复 resolve

### 2.2 Prompt

```tsx
<MenuPrompt
  title="Workspace"
  label="Workspace path"
  value={workspace}
  placeholder={workspace}
  error={workspaceError}
  onSubmit={(value) => {
    const problem = actions.validateWorkspace(value);
    if (problem) return setWorkspaceError(problem);
    const target = actions.normalizeWorkspace(value);
    if (target === workspace) {
      setWorkspacePrompt(undefined);
      return;
    }
    if (workspacePrompt === "configure") {
      setWorkspacePrompt(undefined);
      setPendingWorkspace(target);
      return;
    }
    applyWorkspace(target);
  }}
  onCancel={() => setWorkspacePrompt(undefined)}
  hint="Enter save · Esc cancel"
/>
```

### 2.3 Configure 确认

```tsx
{pendingWorkspace ? (
  <MenuConfirm
    title="Switch workspace"
    message="Switch workspace? Unsaved Configure changes will be discarded."
    confirmLabel="Switch"
    onConfirm={() => applyWorkspace(pendingWorkspace)}
    onCancel={() => setPendingWorkspace(undefined)}
  />
) : null}
```

切换后使用 `key={`${workspace}:${wizardEpoch}`}` 重挂载 WizardApp；`wizardEpoch` 可保留或依赖 workspace key。

---

## 3. 路由调整

```ts
export type MenuRoute =
  | { name: "home" }
  | { name: "session" }
  | { name: "history" }
  | { name: "core-server" }
  | { name: "gateway-real"; back: "home" | "configure" }
  | { name: "configure" }
  | { name: "backup" }
  | { name: "backup-export" }
  | { name: "backup-import" };
```

删除：

- `gateway-shortcut`
- `workspace`

`routeFor`：

```ts
if (initial === "gateway") {
  return hasConfig
    ? { name: "gateway-real", back: "configure" }
    : { name: "configure" }; // MenuApp 设置 initialNotice
}
```

Home Gateway：

```ts
go({ name: "gateway-real", back: "home" });
```

`back()`：

```ts
if (route.name === "gateway-real") {
  setRoute(route.back === "home" ? { name: "home" } : { name: "configure" });
  return;
}
```

删除 `WorkspaceGate` 分支和 `workspace` 路由。

---

## 4. W 的页面接入

### 4.1 Home

```tsx
useKeyboard((event) => {
  if (suspended) return;
  if (event.ctrl || event.meta || event.shift) return;
  if (event.name === "w") onWorkspace();
});
```

- 不处理文本输入；Home 没有输入框
- `suspended` 由 MenuApp 传入，workspace prompt 打开时 true

### 4.2 Configure

`ConfigureView` 只在 wizard menu 视图渲染，因此 W 天然只作用于菜单页：

```tsx
useKeyboard((event) => {
  if (suspended) return;
  if (event.ctrl || event.meta || event.shift) return;
  if (event.name === "w") onWorkspaceRequested();
});
```

`WizardChrome`：

```ts
onWorkspaceRequested?: () => void;
```

删除旧的 `onWorkspace` 菜单项回调。

### 4.3 Gateway

```tsx
useKeyboard((event) => {
  if (view !== "clients" && view !== "actions") return;
  if (busy) return;
  if (event.ctrl || event.meta || event.shift) return;
  if (event.name === "w") onWorkspaceRequested();
});
```

- `port/install/load/edit/check/logs` 不响应 W
- busy（start/stop/reload/install）不响应
- 切换后 GatewayModal 由 MenuApp 使用 `key={workspace}` 重挂载

---

## 5. UI 文案

- Home hint：`↑/↓ move · Enter open · W workspace · C copy · Esc quit`
- Configure hint：`↑/↓ move · Enter open · W workspace · Esc back`
- Gateway clients hint：`↑/↓ select · Enter open · W workspace · Esc back`
- Home/Gateway workspace 修改成功：`Workspace changed`
- Configure 切换确认：`Switch workspace? Unsaved Configure changes will be discarded.`

---

## 6. 无 config 提示

MenuApp 初始化：

```ts
const initialHasConfig = actions.hasConfig(sandbox);
const initialNotice = initialRoute === "gateway" && !initialHasConfig
  ? `No config.json in ${sandbox}. Configure it first.`
  : "";
```

- `atom config gateway` 无 config → Configure + notice
- 不打开 Workspace 输入
- W 仍可在 Configure 使用

---

## 7. 删除 WorkspaceGate

- 删除 `workspace-gate.tsx`
- 删除 imports/usages
- 删除相关测试
- 删除 `WorkspaceGate` 的 breadcrumb/route 分支

---

## 8. 测试矩阵

### 8.1 状态

- Home W → prompt → 有效路径 → workspace 更新、状态刷新
- Home W → 相同路径 → 不重载
- Home W → 无效路径 → 内联错误
- Configure W → 路径不同 → 确认层
  - Cancel：workspace/wizard state 不变
  - Confirm：workspace 更新、WizardApp 重挂载
- Gateway W → 路径不同 → 重挂载、clients 刷新
- Gateway busy 时 W 不响应
- 表单/输入框中输入 w 不触发

### 8.2 路由/CLI

- Home → Gateway 直接 GatewayModal
- `atom config gateway` 有 config → GatewayModal
- `atom config gateway` 无 config → Configure + notice
- 删除 `atom config gateway` Workspace 输入
- 删除 WorkspaceGate/Change workspace

### 8.3 PTY

- 100/64/40 W prompt
- Configure 确认 Cancel/Confirm
- Gateway W 切换
- config gateway 无 config 提示
- 输入框输入 w 不触发

### 8.4 命令

```bash
bun test
ATOM_RUN_STARTUP_VALIDATION=1 bun test src/bootstrap/startup.integration.test.ts
bun run typecheck
bun run typecheck:node
bun run docs:check
git diff --check
```

---

## 9. 回滚

- 保留 `setWorkspace/normalizeWorkspace` actions
- 如 W 输入隔离有问题，可先限制 Home W，再逐步开放 Configure/Gateway
- WorkspaceGate 删除后不保留兼容路由；CLI 行为通过测试覆盖

---

## 10. 验收

- W 只在 Home/Configure/Gateway 主视图生效
- Configure 未保存修改 Confirm 丢弃、Cancel 保留
- Gateway 切换后 clients 使用新 workspace
- 顶级 Gateway 无 WorkspaceGate
- `atom config gateway` 无 config 进 Configure 提示
- Workspace 仅当前进程有效
- 全量测试/PTY/typecheck/docs 通过


---

## 11. WorkspacePicker（追加）

新增 `workspace-picker.tsx`：

```tsx
type WorkspacePickerProps = {
  current: string;
  validateWorkspace: (path: string) => string | undefined;
  onSubmit: (path: string) => void;
  onCancel: () => void;
  fzfPath?: string | null;          // undefined=detect Bun.which, null=fallback
  browse?: (root: string) => Promise<
    { status: "selected"; path: string } |
    { status: "cancelled" } |
    { status: "error"; message: string }
  >; // test seam
};

export function WorkspacePicker({ current, ...props }: WorkspacePickerProps) {
  return (
    <Modal title="ATOM NEO · Workspace" interactive={false}>
      <input value={input} focused onInput={setInput} onSubmit={choose} />
      <MenuScroll>
        {suggestions.map(s => <SelectableRow ... />)}
      </MenuScroll>
      <text>{fzfAvailable ? "Ctrl+F browse with fzf" : "fzf not installed · type a path or choose a suggestion"}</text>
    </Modal>
  );
}
```

- 不使用 `<select>`
- suggestions 来源：current、parent、home、输入路径的直接子目录
- 建议窗口按 Modal/终端高度计算最多 6 行，`windowStart` 保证选中项（含末尾 fzf 行）可见；空间不足隐藏列表
- 隐藏列表时 ↑/↓/Tab 不改变选择，Enter 只按输入框内容校验
- 窄屏（width < 60）footer/hint 使用短文案；contentWidth < 64 使用短标签
- 相对路径相对当前 workspace；空输入显示 `Workspace path is required`
- fzf 可用：`Ctrl+F` / “Browse with fzf…”
- fzf 不可用：隐藏该行，Input + 本地建议 + 手动输入作为 fallback
- fzf exit 1/130：取消/无匹配，返回 Picker；其他非零：stderr 摘要 inline error
- fzf 选中：仍调用 `validateWorkspace` / `normalizeWorkspace`
- Configure 仍走未保存确认

### fzf runner

```ts
async function browseWithFzf(renderer, root) {
  await renderer.suspend();
  try {
    const proc = Bun.spawn(["fzf", "--walker=dir,follow,hidden", `--walker-root=${root}`, ...], {
      stdin: "inherit", stdout: "pipe", stderr: "pipe",
    });
    const [out, err, code] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    if (code === 1 || code === 130) return { status: "cancelled" };
    if (code !== 0) {
      const summary = stderrSummary(err); // 首行、最多 160 字符
      return {
        status: "error",
        message: `fzf exited with code ${code}${summary ? `: ${summary}` : ""}`,
      };
    }
    return out.trim()
      ? { status: "selected", path: out.trim() }
      : { status: "cancelled" };
  } finally {
    await renderer.resume();
  }
}
```

测试使用注入的 `browse` 函数，不实际启动 fzf。
