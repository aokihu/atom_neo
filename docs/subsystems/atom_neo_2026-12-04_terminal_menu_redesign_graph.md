# Atom Neo 终端菜单视觉改造关系图

2026-12-04 · Home 视觉方向已选定，二三级设计稿待审阅

```mermaid
flowchart TD
    App["MenuApp · 路由、workspace、主题"] --> Home["menu-home.tsx · Home"]
    App --> Session["session-view.tsx · Session 菜单"]
    App --> Gateway["GatewayModal.tsx · Clients"]
    App --> Wizard["WizardApp.tsx · embedded"]
    App --> Backup["backup-view.tsx · Backup"]
    Wizard --> Configure["configure-view.tsx · Configure"]
    Wizard --> Gateway
    Home --> Menu["menu-frame.tsx · MenuScreen"]
    Session --> Menu
    Configure --> Menu
    Backup --> Menu
    Menu --> Frame["共用页面骨架 · 标题、路径、底栏"]
    Menu --> Status["ServiceStatus · 分隔线下方"]
    Gateway --> Frame
    Menu --> Select["menu-select.tsx · 选择与激活"]
    Gateway --> Select
    Frame --> Modal["tui-kit Modal · 定位与 Esc"]
```

```mermaid
flowchart TD
    Input["按键或鼠标"] --> Move["移动焦点"]
    Input --> Activate["激活当前项"]
    Input --> Back["Esc 返回"]
    Move --> Selection["更新 selected"]
    Selection --> Preview["更新选中行与预览"]
    Activate --> Action["调用现有路由或操作回调"]
    Back --> Action
    Action --> State["编辑页、确认层或返回父页"]
    State --> Focus["覆盖层接管焦点，关闭后恢复"]
```

`MenuScreen` 通过 `items[selected]` 生成预览。Gateway Clients 使用现有 `selected` 与 `clientItems`，显示的服务状态来自 `fetchGatewayInstances` 的结果。Configure 的 `describeSelection` 读取 wizard 草稿；Backup 仍由 `onExport` 和 `onImport` 进入各自的输入及确认流程。

## 页面层级与视图复用

| 二级入口 | 第三级页面或流程 | 复用的视图类型 |
| --- | --- | --- |
| Session | Core Server | History 内嵌于 Session 右栏。首行显示 Last session，删除使用已有确认层 |
| Gateway Clients | Client actions、Client catalog、Dev Load / Export。Configure 入口额外显示 Port | 目录安装使用包选择列表。开发操作显示启用说明或短表单，诊断使用全宽滚动 |
| Configure | Providers & Models、Gateway Clients | Profiles、Decisions 和 Theme 使用右栏。Save 使用全宽确认层 |
| Backup | Export、Import | 分步输入、模式选择。Import Preview 进入共用差异页 |

| 管理页 | 页内编辑数据 | 持久化入口 |
| --- | --- | --- |
| Providers & Models | 所选 Provider 的 `PendingEdit`，包含模型和凭据的局部修改 | Provider Apply 更新 Configure 草稿，Configure Save 持久化 |

```mermaid
flowchart LR
    Presets["Provider 预设"] --> Editor["分列编辑表单"]
    Editor --> Draft["Configure 草稿"]
    Remove["移除确认"] --> Draft
    Draft --> Save["Save 差异与持久化"]
```
| Gateway Clients | `GatewayInstanceForm` 从 manifest 读取字段。Port 是独立输入 | Save client 立即保存实例。Port 根据 Home 或 Configure 入口走各自提交路径 |

```mermaid
flowchart TD
    Left["左栏选中 History"] --> List["同页右栏显示会话列表"]
    List -->|Enter 或右方向键| Focus["会话列表获得焦点"]
    Focus -->|左方向键或 Esc| Left
    Focus -->|Enter| Open["按所选 sessionId 打开"]
```

```mermaid
flowchart TD
    Configure["Configure 选中项"] --> Inline["Profiles、Decisions、Theme"]
    Configure --> Managers["Providers、Gateway"]
    Configure --> Save["Save"]
    Inline --> Editor["右栏焦点与草稿"]
    Managers --> Page["三级管理页"]
    Save --> Review["同页差异确认"]
```

```mermaid
flowchart TD
    Archive["归档路径"] --> Inspect["检查归档信封"]
    Inspect -->|加密归档| Password["输入密码"]
    Inspect -->|明文归档| Mode["选择 .env 模式"]
    Password --> Mode
    Mode --> Preview["全宽 Import Preview"]
    Preview -->|取消| Mode
    Preview -->|确认| Apply["应用导入"]
```

Configure Save 在已有可审查差异时也进入共用的 `MenuDiffConfirm`。两个入口的提交分别沿用 wizard 保存和 Backup 的导入回调。
