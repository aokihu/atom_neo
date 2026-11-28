# Atom Neo — Configure Back/退出确认修正计划

> 项目：`atom_neo`
> 日期：2026-11-28
> 开发目标：`configure_back_flow`
> 状态：**设计已确认，待实施**
>
> 关联：
> - [文件与代码](./atom_neo_2026-11-28_configure_back_flow_code_and_file.md)
> - [关系图](./atom_neo_2026-11-28_configure_back_flow_graph.md)
> - [Startup Menu 文档](../docs/subsystems/startup-menu.md)

---

## 1. 问题

Configure 已是 Menu 的子页面：

```text
Home → Configure → Back → Home
```

但当前 Back / Esc 始终弹出：

```text
ATOM NEO · QUIT WITHOUT SAVING?
All unsaved changes will be discarded.
[Cancel] [Quit]
```

问题：

1. Back 的语义是“返回 Home”，不是退出 Atom；
2. 即使没有任何未保存修改，也会弹确认；
3. 按钮 `Quit` 与实际行为（回 Home）不一致；
4. first-run 与 Configure 共用同一文案，无法区分。

---

## 2. 决策

| 场景 | 行为 |
|---|---|
| Configure 无未保存修改 → Back/Esc | 直接返回 Home，不弹窗 |
| Configure 有未保存修改 → Back/Esc | 弹 `DISCARD UNSAVED CHANGES?`，Cancel 保留，Discard 返回 Home |
| Configure Save 成功后 → Back/Esc | 直接返回 Home（基线已更新） |
| first-run → Back/Quit | 保持 `QUIT WITHOUT SAVING?` / Cancel / Quit |
| Home Esc | 保持 Quit Atom Neo |

未保存判定只看会写盘的状态：

```text
theme
gatewayPort
profiles
decisionMode
editedProviders
envKeys
```

不比较临时 flat 字段与 pending edit，避免“打开 Provider 又取消”被误判为未保存。

---

## 3. 文案

```text
Configure Back（有修改）:
  ATOM NEO · DISCARD UNSAVED CHANGES?
  Leave Configure without saving? All unsaved changes will be discarded.
  [Cancel] [Discard]

first-run:
  ATOM NEO · QUIT WITHOUT SAVING?
  All unsaved changes will be discarded.
  [Cancel] [Quit]
```

`Discard` 为 destructive；`Cancel` 仍为默认动作。

---

## 4. 验收

- Configure 无修改按 Back/Esc 直接回 Home
- 有修改时显示 Discard 确认；Cancel 保留、Discard 回 Home
- Save 后再 Back 不再弹确认
- first-run 仍为 Quit 文案与行为
- 40/64/100 列不回归
- 全量测试、PTY、typecheck、docs:check、`git diff --check` 通过
