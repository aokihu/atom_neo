# Atom Neo — Configure 保存文案修正计划

> 项目：`atom_neo`
> 日期：2026-11-28
> 开发目标：`configure_save_label`
> 状态：**设计已确认，待实施**
>
> 关联：
> - [文件与代码](./atom_neo_2026-11-28_configure_save_label_code_and_file.md)
> - [关系图](./atom_neo_2026-11-28_configure_save_label_graph.md)
> - [Startup Menu 文档](../docs/subsystems/startup-menu.md)

---

## 1. 背景

Configure 现在是 Menu 的子页面：

```text
Home → Configure → Save → 停留 Configure + Saved
Home → Configure → ‹ Back → Home
```

但菜单项仍叫 `Save & Exit`，保存确认页与 diff 页标题也仍是 `SAVE & EXIT`。
当前行为实际不会退出进程，文案与行为不一致。

first-run wizard 不在 Menu 内，保存后确实结束向导并进入启动流程，
因此 first-run 的 `Save & Exit` 保持不动。

---

## 2. 决策

| 场景 | 文案 | 行为 |
|---|---|---|
| Configure 菜单项 | `Save` | 打开保存确认，不退出 |
| Configure 保存摘要页 | `ATOM NEO · SAVE` / `Save` | 确认后进入 diff 或写盘 |
| Configure diff 页 | `SAVE` | 写入后停留 Configure，显示 `Saved` |
| first-run 保存摘要页 | `ATOM NEO · SAVE & EXIT` / `Save & Exit` | 保持原行为 |
| Back | `‹ Back` | 返回 Home |

不改变：

- Save 的 diff 预览、快照写盘、Cancel 返回
- `Saved` notice
- Back/Esc 的未保存确认
- first-run 流程

---

## 3. 实施范围

1. `configure-view.tsx`：菜单项 `Save & Exit` → `Save`
2. `ConfirmModal.tsx`：按 `state.mode` 区分 config / first-run 文案
3. `WizardApp.tsx`：config diff 标题 `SAVE & EXIT` → `SAVE`
4. 测试：Configure 断言 `Save`，新增 first-run 仍为 `SAVE & EXIT`
5. 文档与 README 同步；历史 notes 保留原文

---

## 4. 验收

- Configure 菜单显示 `Save`，不再出现 `Save & Exit`
- 保存确认页 config 显示 `SAVE`；first-run 仍显示 `SAVE & EXIT`
- 保存后停留 Configure 并显示 `Saved`
- 40/64/100 列不回归
- 全量测试、PTY、typecheck、docs:check、`git diff --check` 通过
