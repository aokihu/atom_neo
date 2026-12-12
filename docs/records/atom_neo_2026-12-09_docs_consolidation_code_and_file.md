# Atom Neo 文档整合文件变更

| 操作 | 文件或目录 | 内容 |
|---|---|---|
| 已迁移 | `generated_images/` → `docs/assets/design/` | 22 张原始 PNG，保留原文件名和内容 |
| 合并 | `docs/subsystems/` 中的 2026-11-19、11-20、12-04、12-08 四组三件套 → `docs/records/tui-design.md` | 关键设计取舍、历史验收、设计图索引。现行交互回写到 `startup-menu.md` 和 `first-run-wizard.md` |
| 合并 | `docs/communication/gateway-development-plan.md` 和 `atom_neo_2026-11-14_gateway_client_packaging_*.md` → `docs/records/gateway-delivery.md` | G0–G6 的交付结论、关键设计决策、验收与发布待办 |
| 迁移 | `docs/clients/telegram-bot.md` → `docs/communication/telegram-bot.md` | 更新 Gateway、配置及验收文档中的相对链接 |
| 合并 | `docs/code-review-2026-11-10/` 的 12 份文件 → `docs/records/code-review*.md` 共四份 | 总审查、S9、S11、S12 各一份。保留预算、问题编号和验收状态 |
| 修改 | `docs/index.md`、`docs/records/README.md`、`docs/overview/project-structure.md` | 新导航、历史索引和目录结构 |
| 修改 | 指向迁移文件的文档和项目内引用 | 更新 `notes/` 中的受影响链接、`scripts/check-code-size.ts` 的 S12 文档注释，以及 `scripts/README.md` 的实验链接 |

合并后的原文件可从迁移前的 Git 提交中查看。对照现行源码核实会改变读者操作的描述，包括 CLI、键盘导航、Configure 写盘、Gateway 端口和实例配置。现有文档服务已支持 `/assets/` 和 PNG，复用当前实现。

历史页面使用相对路径引用图片。同一路径可用于 Git 仓库阅读和本地文档服务。

```markdown
![页面或交互说明](../assets/design/原文件名.png)
```

```bash
bun run docs:check
bun test docs/server.test.ts
git diff --check
```

[整合计划](./atom_neo_2026-12-09_docs_consolidation_plan.md) · [目录与引用关系](./atom_neo_2026-12-09_docs_consolidation_graph.md)
