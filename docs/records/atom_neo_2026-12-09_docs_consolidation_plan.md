# Atom Neo 文档整合计划

2026-12-09 · 图片迁移完成，文档合并待确认

## 当前情况

`docs/` 有 83 份 Markdown、10 个一级目录。整合计划编写前，首页列了 79 项。启动菜单和 Configure 交互被分散在四轮共 12 份实施文档里。Gateway 有四份交叉引用的实施文档。已结项的代码审查单独占一个一级目录，包含 12 份文档。原 `generated_images/` 的 22 张 PNG 共 30.1 MiB，现已放在 `docs/assets/design/`。

## 整合方案

1. 在合并后的 TUI 设计记录中集中索引 `docs/assets/design/` 的原图。根据图像内容标注页面和版本，确认对应关系后用本地文件取代开发计划中的个人素材库链接。
2. 将启动菜单和 Configure 的现行交互分别写入 `subsystems/startup-menu.md` 与 `subsystems/first-run-wizard.md`。以当前实现为准处理不同阶段的规格冲突。将四轮实施文档合为一份 TUI 设计记录，保留关键取舍、验收场景和图片。配置格式、Gateway 接入契约继续使用现有专题文档。
3. 将 Gateway 推进计划、实施清单和关系图合为一份交付记录。保留实际验收结果、待执行的 Telegram 真实平台验收和发布事项，以及到详细验收清单的链接。Telegram Client 文档移入 `communication/`，与 Gateway 契约相邻。
4. 将全量审查及 S9、S11、S12 各自的结论、计划和关系图整合为四份历史记录。保留问题编号、关键设计约束、验收、未关闭项和 S12 预算。原始长文通过 Git 历史追溯。
5. 首页按开发入门、架构与运行、接口与接入、历史与设计资料组织。历史条目从 `records/README.md` 进入。补齐受迁移影响的跨文档链接、项目结构说明和仓库内引用。

## 验收

- 所有图片均位于 `docs/assets/design/`。迁移前后逐张校验 SHA-256，确认根目录已清空原图片目录，设计记录能找到全部图片。
- 将文档一级目录从 10 个减为 8 个。首页按主题导航，现行规格和历史验收可通过首页到达。
- 合并前逐份确认独有信息已有去向，且原始文件可由 Git 历史恢复。保留仍适用的标题锚点，检查所有迁移路径及仓库内链接。
- 运行 `bun run docs:check`、`bun test docs/server.test.ts` 和 `git diff --check`。从文档服务请求首页、合并页及设计图，核对链接和 HTTP 响应。

[文件变更](./atom_neo_2026-12-09_docs_consolidation_code_and_file.md) · [目录与引用关系](./atom_neo_2026-12-09_docs_consolidation_graph.md)
