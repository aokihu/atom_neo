# Atom Neo 设计遗留文件清理计划

2026-12-09 · 待确认

## 范围

待确认的归档范围为根目录的旧视觉验收记录和 2 个开发快照。两个 12 月 5 日的快照包含本地 Git 对象库中没有的提交，归档到仓库外以便恢复。22 张生成图片已按[文档整合计划](./atom_neo_2026-12-09_docs_consolidation_plan.md)迁入 `docs/assets/design/`。

经核对，Configure 快照和功能分支的 v1.25.1 备份均可从现有 `origin/main` 基线及 `main` 的 v1.25.1 备份恢复，按用户要求将这两个重复文件移入废纸篓。保留现行 UI 规格、运行文档、源码、工作区改动、本地配置和 `main` 的 v1.25.1 备份。

## 执行与验收

1. 获得确认后，复查清单、文件引用和归档路径。
2. 将清单中的文件移到仓库旁的 `/Volumes/Projects/atom_neo-design-archive-2026-12-09/`，按原目录结构存放。
3. 核对项目内的原路径已清空、归档文件的校验值与迁移前一致、现行文档链接有效。对比 Git 状态，确认与清单无关的改动未受影响。

[文件清单与验证示例](./atom_neo_2026-12-09_design_artifact_cleanup_code_and_file.md) · [引用关系](./atom_neo_2026-12-09_design_artifact_cleanup_graph.md)
