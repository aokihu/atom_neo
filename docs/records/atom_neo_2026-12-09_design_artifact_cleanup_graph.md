# Atom Neo 设计遗留文件引用关系

```mermaid
flowchart LR
    Index["docs/index.md"] --> Menu["终端菜单改版规格"]
    Index --> Configure["Configure UI 规格"]
    Index --> Cleanup["清理计划、文件清单与引用关系"]
    Configure --> Menu
    Configure --> Runtime["startup-menu.md"]
    Images["22 张生成设计图"] --> Assets["docs/assets/design/"]
    QA["design-qa.md"] --> Archive["仓库外归档"]
    Checkpoints["2 个开发快照"] --> Archive
    Duplicates["2 个重复备份"] --> Trash["废纸篓"]
```

现行设计文档使用文档链接描述规格与实现关系。项目代码、构建脚本与现行文档未发现对归档清单的直接依赖。
