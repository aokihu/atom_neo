# Configure UI 组件与焦点关系

```mermaid
flowchart TD
    Menu["ConfigureView / 管理页"] --> Form["ConfigForm / 字段焦点"]
    Form --> Select["浮层 MenuSelect / 候选焦点"]
    Select -->|"确认或取消后回焦"| Form
    Form -->|"Tab"| Actions["ModalActionBar / 操作焦点"]
    Actions -->|"Tab 或 Shift+Tab"| Form
    Actions -->|"Apply"| Draft["Wizard 草稿"]
    Draft -->|"Save"| Review["MenuDiffConfirm / 全宽审阅"]
    Review -->|"确认"| Files["工作区配置"]
    Review -->|"取消"| Draft
```

Gateway 实例表单复用字段组件和焦点规则。其实例保存动作通过 Gateway 的现有保存入口执行。
