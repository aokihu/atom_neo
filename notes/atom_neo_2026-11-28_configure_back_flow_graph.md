# Atom Neo — Configure Back/退出确认关系图

> 项目：`atom_neo`
> 日期：2026-11-28
> 开发目标：`configure_back_flow`
> 状态：**设计已确认，待实施**
>
> 计划见 [plan](./atom_neo_2026-11-28_configure_back_flow_plan.md)；
> 文件与代码见 [code_and_file](./atom_neo_2026-11-28_configure_back_flow_code_and_file.md)。

---

## 1. 路由语义

```text
Home
  ├─ Configure
  │    ├─ Save  → 写盘 → 停留 Configure + Saved
  │    └─ Back  → Home
  │
  └─ Esc → Quit Atom Neo

first-run wizard
  └─ Save & Exit / Quit → 结束向导
```

Configure 的 Back 不是退出 Atom，因此不能复用 first-run 的 Quit 文案。

---

## 2. Back 决策

```text
Configure Back/Esc
  │
  ├─ baseline == wizard
  │     └─ onAbort → MenuApp Home（无弹窗）
  │
  └─ baseline != wizard
        └─ WizardQuitConfirm(mode=config)
              title  DISCARD UNSAVED CHANGES?
              action Cancel / Discard
                ├─ Cancel  → 停留 Configure
                └─ Discard → onAbort → Home
```

保存成功后：

```text
finishSave
  ├─ commit
  ├─ baseline = wizard
  └─ onComplete → Saved
```

之后再 Back，`baseline == wizard`，直接 Home。

---

## 3. 状态关系

```text
WizardApp
  ├─ ui.wizard       当前编辑状态
  ├─ baseline        mount 时的 wizard / 最近一次 Save 后的 wizard
  ├─ dirty           hasUnsavedChanges(wizard, baseline)
  └─ quitConfirm     是否显示确认层

hasUnsavedChanges 比较：
  theme
  gatewayPort
  profiles
  decisionMode
  editedProviders
  envKeys
```

不比较：

```text
provider / apiKeyEnv / apiKey / models / customBaseUrl / thinking / contextLimit
pending
```

这些是编辑过程中的临时投影；取消编辑不应触发“未保存”。

---

## 4. 组件调用

```text
ConfigureView
  Back / Esc
    └─ onBackRequested()
          └─ WizardApp.requestConfigureBack()
                ├─ !dirty → MenuApp.onAbort()
                └─ dirty  → dispatch quit-request

WizardQuitConfirm
  mode="config"     → DISCARD UNSAVED CHANGES? / Cancel / Discard
  mode="first-run"  → QUIT WITHOUT SAVING?      / Cancel / Quit
```

`WizardQuitConfirm` 默认 first-run，保持其它调用点不变。

---

## 5. 风险

| 区域 | 风险 | 缓解 |
|---|---|---|
| dirty 判定 | 临时字段误判 | 只比较写盘字段 + 单测 |
| Save 后基线 | 仍弹确认 | finishSave 更新 baseline + 测试 |
| first-run 误改 | Quit 被替换 | mode 默认 first-run + 双模式测试 |
| Esc 路由 | 与 Home Quit 混淆 | Configure 用 onBackRequested，Home 保持 quitConfirm |
| 未保存提示 | 用户丢失设置 | 默认 Cancel，Discard 为 destructive |
