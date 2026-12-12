# Atom Neo 设计遗留文件清单

## 归档清单

| 项目路径 | 依据 |
|---|---|
| `design-qa.md` | 已结案的历史视觉验收，证据路径指向旧工作机目录和临时文件 |
| `atom_neo_checkpoint_2026-12-05.bundle` | 视觉改版分支早期快照，包含只存在于备份中的提交 |
| `atom_neo_current_changes_2026-12-05.bundle` | 视觉改版分支工作区快照，包含只存在于备份中的提交 |

## 重复备份清理

| 项目路径 | 依据 |
|---|---|
| `atom_neo_configure_ui_checkpoint_2026-12-08.bundle` | Configure 快照，提交 `3a8a428` 已包含在 `main` 的 v1.25.1 备份 |
| `atom_neo_v1.25.1_2026-12-09.bundle` | 功能分支备份，指向同一发布提交 `716c49d` |

这两个文件移入废纸篓。保留的 `atom_neo_main_v1.25.1_2026-12-09.bundle` 已在以本地 `origin/main` 为基线的临时仓库中验证，恢复了当前 `main` 的 33 个后续提交。

## 文档与验证

新增本次清理的计划、文件清单和引用关系文档，并在 `docs/index.md` 增加入口。清理只涉及文件归档。

```bash
git status --short -- design-qa.md '*.bundle'
git diff --check
```

同时对照归档前后的 SHA-256 校验值核对验收记录和两个开发快照。
