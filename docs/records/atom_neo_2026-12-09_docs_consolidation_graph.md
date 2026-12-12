# Atom Neo 文档目录与引用关系

```mermaid
flowchart TD
    Index["docs/index.md"]
    Index --> Overview["overview/ 和 standards/"]
    Index --> Runtime["core/、pipelines/、subsystems/"]
    Index --> Communication["communication/"]
    Index --> Records["records/README.md"]
    Records --> Design["TUI 设计与验收记录"]
    Records --> Delivery["Gateway 交付记录"]
    Records --> Review["总审查与 S9 / S11 / S12"]
    Design --> Images["assets/design/ · 22 张设计图"]
    Design --> Menu["subsystems/startup-menu.md"]
    Design --> Configure["subsystems/first-run-wizard.md"]
    Delivery --> Gateway["communication/gateway-client-design.md"]
    Delivery --> Acceptance["真实平台与 G6 验收记录"]
    Communication --> Telegram["communication/telegram-bot.md"]
```

原有 `clients/` 的 Telegram 文档并入 `communication/`。原有 `code-review-2026-11-10/` 的审查资料整合到 `records/`。首页通过现行专题和历史索引提供入口。

[整合计划](./atom_neo_2026-12-09_docs_consolidation_plan.md) · [文件变更](./atom_neo_2026-12-09_docs_consolidation_code_and_file.md)
