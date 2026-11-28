# Atom Neo — Configure 保存文案修改文件与代码

> 项目：`atom_neo`
> 日期：2026-11-28
> 开发目标：`configure_save_label`
> 状态：**设计已确认，待实施**
>
> 计划见 [plan](./atom_neo_2026-11-28_configure_save_label_plan.md)；
> 关系图见 [graph](./atom_neo_2026-11-28_configure_save_label_graph.md)。

---

## 1. 文件影响面

| 文件 | 动作 | 说明 |
|---|---|---|
| `src/packages/config-tui/src/menu/configure-view.tsx` | 修改 | 菜单项 `Save & Exit` → `Save` |
| `src/packages/config-tui/src/components/ConfirmModal.tsx` | 修改 | config 显示 `SAVE`/`Save`；first-run 保持 `SAVE & EXIT` |
| `src/packages/config-tui/src/components/WizardApp.tsx` | 修改 | config diff 标题 → `SAVE` |
| `src/packages/config-tui/src/menu/configure-view.test.tsx` | 修改 | 菜单项断言 `Save` |
| `src/packages/config-tui/src/menu/menu-app.test.tsx` | 修改 | Configure 的 `Save` 路径、标题断言 |
| `src/packages/config-tui/src/components/wizard-chrome.test.tsx` | 修改 | config / first-run ConfirmModal 文案 |
| `src/bootstrap/startup.integration.test.ts` | 修改 | PTY `Save` / `SAVE` 等待文本 |
| `docs/subsystems/startup-menu.md` | 修改 | Configure 菜单与保存语义 |
| `docs/subsystems/first-run-wizard.md` | 修改 | 区分 Configure `Save` 与 first-run `Save & Exit` |
| `docs/tui-interface.md` | 修改 | 当前实现描述 |
| `docs/subsystems/configuration.md` | 修改 | 写盘入口名称 |
| `src/packages/config-tui/README.md` | 修改 | 测试清单描述 |
| `src/packages/config-tui/src/menu/README.md` | 修改 | Configure 菜单项 |
| `src/bootstrap/README.md` | 修改 | 如包含 `Save & Exit` 则同步 |

不修改：

- first-run wizard 的保存行为
- Save diff / 快照 / Cancel 逻辑
- 路由与 W workspace
- 历史 notes（2026-11-20 / 2026-11-24）

---

## 2. 核心代码

### 2.1 菜单项

```tsx
export function buildMenuItems(state: WizardState): { label: string; value: MenuKey }[] {
  const providerCount = Object.keys(state.editedProviders).length;
  return [
    { label: `Providers (${providerCount})`, value: "providers" },
    { label: "Model Profiles", value: "profiles" },
    { label: "Decisions", value: "decisions" },
    { label: `Theme (${state.theme})`, value: "theme" },
    { label: `Gateway (clients · port ${state.gatewayPort})`, value: "gateway" },
    { label: "Save", value: "save" },
  ];
}
```

### 2.2 ConfirmModal 按模式区分

```tsx
const configMode = state.mode === "config";
const title = configMode ? "ATOM NEO · SAVE" : "ATOM NEO · SAVE & EXIT";
const actions: ModalAction[] = [
  { key: "back", label: "Back", role: "cancel" },
  { key: "save", label: configMode ? "Save" : "Save & Exit", role: "confirm", variant: "primary" },
];
```

`ModalAction` 需要在组件内构造；不要把 config 文案写死到模块级常量。

### 2.3 config diff 标题

```tsx
<MenuDiffConfirm
  title="SAVE"
  ...
  confirmLabel="Save"
/>
```

该分支只在 `mode === "config"` 使用。

### 2.4 first-run 不变

```tsx
// WizardApp.tsx (first-run)
<ConfirmModal state={wizard} onSave={onSave} onBack={...} />
// → ATOM NEO · SAVE & EXIT
```

---

## 3. UI 文案

```text
Configure:
  Providers (2)
  Model Profiles
  Decisions
  Theme (dracula)
  Gateway (clients · port 3000)
  Save
  ‹ Back

config Save 摘要:
  ATOM NEO · SAVE
  [Back] [Save]

config diff:
  ATOM NEO · SAVE
  [Cancel] [Save]

first-run:
  ATOM NEO · SAVE & EXIT
  [Back] [Save & Exit]
```

---

## 4. 测试矩阵

- `buildMenuItems` 最后一项为 `Save`
- Configure 渲染包含 `Save`，不包含 `Save & Exit`
- Configure → Save → `ATOM NEO · SAVE` → diff → Save → 停留 Configure + `Saved`
- diff Cancel 返回 Configure，不写盘
- first-run 仍显示 `ATOM NEO · SAVE & EXIT`
- PTY 100/64/40 等待 `Save`
- PTY config 保存流等待 `SAVE`
- 不出现旧的 config `SAVE & EXIT` 残留

---

## 5. 命令

```bash
bun test
ATOM_RUN_STARTUP_VALIDATION=1 bun test src/bootstrap/startup.integration.test.ts
bun run typecheck
bun run typecheck:node
bun run docs:check
git diff --check
```

---

## 6. 验收

- Configure 只显示 `Save`
- config 保存确认不再出现 `Exit`
- first-run 保持 `Save & Exit`
- 保存后停留 Configure
- 全量测试/PTY/typecheck/docs 通过
