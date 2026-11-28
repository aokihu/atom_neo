# Atom Neo — Configure Back/退出确认文件与代码

> 项目：`atom_neo`
> 日期：2026-11-28
> 开发目标：`configure_back_flow`
> 状态：**设计已确认，待实施**
>
> 计划见 [plan](./atom_neo_2026-11-28_configure_back_flow_plan.md)；
> 关系图见 [graph](./atom_neo_2026-11-28_configure_back_flow_graph.md)。

---

## 1. 文件影响面

| 文件 | 动作 | 说明 |
|---|---|---|
| `src/packages/config-tui/src/wizard/wizard-commit.ts` | 修改 | 新增 `hasUnsavedChanges(current, baseline)` |
| `src/packages/config-tui/src/components/WizardApp.tsx` | 修改 | baseline/dirty；Back 请求；保存后更新基线；QuitConfirm 传 mode |
| `src/packages/config-tui/src/menu/configure-view.tsx` | 修改 | Back/Esc 改用 `onBackRequested` |
| `src/packages/config-tui/src/wizard/wizard-overlays.tsx` | 修改 | `WizardQuitConfirm` 支持 config/first-run 文案 |
| `src/packages/config-tui/src/wizard/wizard-commit.test.ts` | 修改 | 未保存判定单测 |
| `src/packages/config-tui/src/components/wizard-chrome.test.tsx` | 修改 | config/first-run 两种确认文案与动作 |
| `src/packages/config-tui/src/menu/menu-app.test.tsx` | 修改 | Back 无修改直回、Dirty 确认、Save 后直回 |
| `docs/subsystems/startup-menu.md` | 修改 | Back 语义 |
| `docs/subsystems/first-run-wizard.md` | 修改 | Configure 与 first-run 区分 |
| `src/packages/config-tui/src/menu/README.md` | 修改 | Configure 行为 |

不修改：

- Save 写盘、diff、快照逻辑
- first-run 保存/退出行为
- Home Esc 的 Quit Atom Neo
- W workspace 确认

---

## 2. 未保存判定

```ts
const SAVED_FIELDS = [
  "theme",
  "gatewayPort",
  "profiles",
  "decisionMode",
  "editedProviders",
  "envKeys",
] as const;

export function hasUnsavedChanges(current: WizardState, baseline: WizardState): boolean {
  return SAVED_FIELDS.some(field =>
    JSON.stringify(current[field]) !== JSON.stringify(baseline[field]),
  );
}
```

说明：

- 只用会写盘的状态，忽略 `provider/apiKey/models/...` 等临时 flat 字段
- `beginEdit` / `updatePendingApiKey` 不改变 `editedProviders`，取消编辑不会误判
- `finishSave` 后把 baseline 更新为当前 wizard

---

## 3. WizardApp

```tsx
const [baseline, setBaseline] = useState(ui.wizard);
const dirty = hasUnsavedChanges(wizard, baseline);

const requestConfigureBack = () => {
  if (mode === "config" && !dirty) {
    onAbort();
    return;
  }
  dispatch({ type: "quit-request" });
};

const finishSave = (snapshot?: Record<string, any>) => {
  commit(sandboxPath, wizard, snapshot);
  setBaseline(wizard);
  dispatch({ type: "confirm-back" });
  onComplete();
};
```

渲染：

```tsx
<ConfigureView
  ...
  onBackRequested={requestConfigureBack}
/>

<WizardQuitConfirm
  open={ui.quitConfirm}
  mode={mode}
  onQuit={onAbort}
  onCancel={() => dispatch({ type: "quit-cancel" })}
/>
```

---

## 4. ConfigureView

```tsx
export function ConfigureView({
  ui, dispatch, workspace, gateway, core, suspended,
  onWorkspaceRequested, onBackRequested, notice, error,
}: {
  ...
  onBackRequested: () => void;
}) {
  ...
  onSelect={(key) => {
    if (key === "back") onBackRequested();
    else dispatch({ type: "menu-select", key: key as WizardMenuKey });
  }}
  onBack={onBackRequested}
}
```

---

## 5. WizardQuitConfirm

```tsx
export function WizardQuitConfirm({
  open, mode = "first-run", onQuit, onCancel,
}: {
  open: boolean;
  mode?: WizardMode;
  onQuit: () => void;
  onCancel: () => void;
}) {
  const config = mode === "config";
  const actions: ModalAction[] = [
    { key: "cancel", label: "Cancel", role: "cancel" },
    {
      key: "quit",
      label: config ? "Discard" : "Quit",
      role: "destructive",
      variant: "danger",
    },
  ];
  return (
    <Modal
      title={config ? "ATOM NEO · DISCARD UNSAVED CHANGES?" : "ATOM NEO · QUIT WITHOUT SAVING?"}
      ...
    >
      <text>
        {config
          ? "Leave Configure without saving? All unsaved changes will be discarded."
          : "All unsaved changes will be discarded."}
      </text>
    </Modal>
  );
}
```

默认 `first-run` 保持既有调用与测试不变。

---

## 6. 测试矩阵

### 6.1 纯函数

- 初始状态与自身 baseline → false
- theme / gatewayPort / profiles / decisionMode / editedProviders / envKeys 变化 → true
- 仅 flat 临时字段变化 → false
- 取消 pending edit → false

### 6.2 menu-app

- Configure 无修改：Esc/Back → 直接 Home，无 `QUIT WITHOUT SAVING?`
- 改主题后 Esc：显示 `DISCARD UNSAVED CHANGES?`
  - Esc/Cancel → 停留 Configure，主题保留
  - →/Discard → Home
- 改主题 → Save → Saved → Esc → 直接 Home，不再确认
- 40/64 列文案不折行

### 6.3 wizard-chrome

- `WizardQuitConfirm mode="config"` → `DISCARD UNSAVED CHANGES?` / `Discard`
- `WizardQuitConfirm`（默认 first-run）→ `QUIT WITHOUT SAVING?` / `Quit`
- 40 列标题单行

### 6.4 PTY

- `atom config` 无修改 Esc → Home
- 修改后 Esc → Discard 确认
- first-run 仍出现 `QUIT WITHOUT SAVING?`

---

## 7. 命令

```bash
bun test
ATOM_RUN_STARTUP_VALIDATION=1 bun test src/bootstrap/startup.integration.test.ts
bun run typecheck
bun run typecheck:node
bun run docs:check
git diff --check
```
