# Atom Neo — Configure 保存文案关系图

> 项目：`atom_neo`
> 日期：2026-11-28
> 开发目标：`configure_save_label`
> 状态：**设计已确认，待实施**
>
> 计划见 [plan](./atom_neo_2026-11-28_configure_save_label_plan.md)；
> 文件与代码见 [code_and_file](./atom_neo_2026-11-28_configure_save_label_code_and_file.md)。

---

## 1. 模式与文案

```text
WizardApp(mode)
  ├─ mode = "config"     → Configure（Menu 子页面）
  │    菜单项：Save
  │    摘要页：ATOM NEO · SAVE
  │    diff  ：ATOM NEO · SAVE
  │    保存后：停留 Configure + Saved
  │
  └─ mode = "first-run"  → 首次运行向导
       摘要页：ATOM NEO · SAVE & EXIT
       保存后：结束向导，进入启动流程
```

---

## 2. Configure 保存流

```text
Configure menu
  │ Enter on "Save"
  ▼
ConfirmModal (mode=config)
  title = ATOM NEO · SAVE
  action = Save
  │
  ├─ Back → Configure
  └─ Save
       ▼
     buildConfigDiff
       ├─ 无变化 → commit → onComplete → Saved
       └─ 有变化 → MenuDiffConfirm
                     title = ATOM NEO · SAVE
                     confirmLabel = Save
                       ├─ Cancel → Configure
                       └─ Save → commit(snapshot) → onComplete → Saved
```

`onComplete` 只刷新 theme/gatewayPort 并 `setNotice("Saved")`，不改变路由。

---

## 3. first-run 保存流（保持不变）

```text
Wizard confirm
  title = ATOM NEO · SAVE & EXIT
  action = Save & Exit
    ▼
  save() → commit → onComplete → 启动/退出
```

---

## 4. 代码关系

```text
configure-view.tsx
  buildMenuItems()
    └─ { label: "Save", value: "save" }

wizard-reducer.ts
  menu-select "save" → view "confirm"

ConfirmModal.tsx
  state.mode === "config"
    ├─ title  ATOM NEO · SAVE
    └─ action Save
  else
    ├─ title  ATOM NEO · SAVE & EXIT
    └─ action Save & Exit

WizardApp.tsx
  pendingSave
    └─ MenuDiffConfirm title="SAVE" confirmLabel="Save"
  finishSave()
    ├─ commit
    ├─ dispatch confirm-back
    └─ onComplete → MenuApp.setNotice("Saved")
```

---

## 5. 风险

| 区域 | 风险 | 缓解 |
|---|---|---|
| ConfirmModal 共用 | first-run 被误改为 Save | `state.mode` 分支 + 双模式测试 |
| 测试等待文本 | PTY 停在旧 `SAVE & EXIT` | 全局 rg + PTY 更新 |
| 文档 | first-run 与 Configure 混淆 | 明确区分两种模式 |
| 历史 notes | 旧设计仍写 Save & Exit | 保留历史，不改写；当前文档为准 |
