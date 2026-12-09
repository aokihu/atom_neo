# Atom Neo 终端菜单视觉改造文件与代码

2026-12-04 · Home 视觉方向已选定，二三级设计稿待审阅。下列代码为提案示意。

| 文件 | 拟修改内容 |
| --- | --- |
| `src/packages/config-tui/src/menu/menu-frame.tsx` | 提取供 MenuScreen 和 Gateway Clients 共用的页面骨架。共享标题、版本、路径、正文起点、响应式计算和快捷键区。预览标题使用正常大小写，说明按字符宽度显示 |
| `src/packages/config-tui/src/menu/menu-home.tsx`、`home-dashboard.tsx` | Home 使用同一份入口数据，删去 ASCII 字标和重复的卡片定义。宽屏使用导航与预览，保留鼠标 hover/click；窄屏复用现有的原生列表 |
| `src/packages/config-tui/src/menu/menu-select.tsx` | 继续使用原生 Select 的键盘、滚动与焦点渲染。先验证鼠标选择与激活，必要时复用 Home 现有鼠标接线，通过同一组选择和激活回调，不叠放第二份可聚焦列表 |
| `src/packages/config-tui/src/menu/session-view.tsx`、`history-view.tsx`、`core-server-view.tsx` | Session 左栏保留 New Chat、History、Core Server、Back。复用 History 的查询、刷新与删除确认，在同一 Session 页内显示会话列表并管理左右栏焦点。Core Server 保持独立页 |
| `src/packages/config-tui/src/menu/menu-routes.ts` | 将 History 从独立路由移到 Session 的本地选择状态。Core Server 仍从 Session 进入和返回 |
| `src/packages/config-tui/src/components/GatewayModal.tsx`、`GatewayClientCatalog.tsx`、`GatewayInstanceForm.tsx` | Clients 作为统一管理外壳，安装使用独立的目录选择组件，开发目录加载和打包只显示在开发模式。复用 manifest 校验、`SecretFieldInput`、状态查询和现有操作回调。诊断和日志复用脱敏与全宽 `MenuScroll` |
| `src/bootstrap/gateway-actions.ts`、`src/packages/config-tui/src/gateway-status.ts` | 注入异步目录查询与选中版本的安装动作。Bootstrap 暂接 Fake API，限定 mock 数据与模拟安装副作用；目录加载和打包通过可选 developer 能力开启 |
| `src/packages/config-tui/src/menu/configure-view.tsx`、`backup-view.tsx` | Configure 根据选中项显示右栏摘要或编辑器，沿用 Session 的左右栏焦点规则。Providers 和 Gateway 继续打开各自管理页。Backup 复用现有流程与确认层 |
| `src/packages/config-tui/src/components/ProvidersModal.tsx`、`ProviderEditor.tsx`、`ProviderPresets.tsx` | 使用原生 Select、ScrollBox 与 Flex 布局展示预设和分列字段。复用 `PendingEdit`、遮罩输入与验证，右栏按钮确认本地编辑 |
| `src/packages/config-tui/src/wizard/wizard-edit.ts`、`wizard-commit.ts`、`use-wizard-save.ts` | 校验移除时的模型引用和剩余 LLM。按草稿和上次保存基线生成删除列表，预览和写入使用同一合并逻辑 |
| `src/packages/tui-kit/src/modal/ModalActionBar.tsx` | 增加供 Provider 右栏使用的按钮布局，复用主题和动作类型 |
| `src/packages/config-tui/src/components/ProfilesModal.tsx`、`DecisionsModal.tsx`、`ThemeModal.tsx` | 字段、校验、选择逻辑与初次配置流程共用，embedded Configure 将它们放入右栏，初次配置留在现有向导中 |
| `src/packages/config-tui/src/components/WizardApp.tsx`、`src/packages/config-tui/src/wizard/WizardViews.tsx`、`src/packages/config-tui/src/wizard/wizard-reducer.ts` | 将 Configure 的编辑焦点与 wizard 的草稿、提交和返回动作接通。保存入口调用现有差异准备与提交逻辑，在 Configure 上显示一次确认。Decisions 里的 Provider 跳转保留返回目标 |
| `src/packages/config-tui/src/menu/menu-diff.tsx` | Configure Save 和 Backup Import 复用全宽差异读区。Configure 的确认层保留页面标题，确认动作与底栏相邻，维持滚动、复制和取消处理 |
| `src/packages/config-tui/src/menu/menu-app.tsx` | 向 Session 注入原 History 的打开与刷新回调。使用现有 `ThemeProvider` 为默认 `edex` 映射石墨颜色，映射后的 `bg.page` 覆盖 renderer 的固定底色，其他主题仍按名称加载 |
| `src/packages/tui-kit/src/modal/Modal.tsx`、`types.ts` | 为共用页面骨架提供关闭外框的可选参数，复用现有定位和 Esc 处理。跟随 `menuContentWidth` 统一扣除边框与内边距所占字符列 |
| `src/packages/config-tui/src/menu/README.md`、`docs/subsystems/startup-menu.md`、`docs/tui-interface.md` | 实施后更新目录摘要、菜单运作和响应式约束 |

## 预览示例

Home 与 Session 传入现有 Gateway/Core 状态。共享 `MenuScreen` 将 `ServiceStatus` 渲染在页头分隔线之后。切换导航项目只更新右栏预览。

Home 的入口定义可以直接驱动预览。`MenuScreen` 已有 `items` 和 `preview` 参数，焦点变化通过已有受控选择路径更新。

```tsx
const items: MenuItem[] = [
  { key: "session", label: "Session", detail: "Continue or open a previous session, or start a new chat." },
  { key: "gateway", label: "Gateway", detail: "Manage clients, packages, and diagnostics." },
  { key: "configure", label: "Configure", detail: "Edit providers, models, and theme." },
  { key: "backup", label: "Backup", detail: "Export or import workspace configuration." },
  { key: "quit", label: "Quit", detail: "Close Atom Neo." },
];

const preview = (item: MenuItem): MenuPreview => ({
  title: item.label,
  lines: item.detail ? [item.detail] : [],
});
```

History 沿用 `MenuActions.listSessions()` 的顺序。取第一条 TUI 来源会话，在置顶后的呈现中为它加 `Last session` 标签。

```tsx
const latestTuiSession = sessions.find(session => session.initiator.type === "tui");
const orderedSessions = latestTuiSession
  ? [latestTuiSession, ...sessions.filter(session => session.sessionId !== latestTuiSession.sessionId)]
  : sessions;
```

在 History 中用同一份有序记录生成右栏，按当前条目的 ID 调用打开、复制与删除回调。左右栏共享同一页的焦点状态，只有当前栏消费方向键和 Enter。删除确认打开时暂停两栏输入，关闭后恢复会话列表焦点。

Gateway 的离线状态由现有 `offline` 派生。优先呈现未加载与加载失败，再呈现最近一次成功查询的离线状态和空列表。这样请求失败后，先前的离线结果不会被当作本次结果。以下离线示例与操作列表同层呈现。

```tsx
{clients != null && offline && (
  <box flexDirection="column" flexShrink={0}>
    <box flexDirection="row" gap={1}>
      <text fg={colors.text.primary}>Gateway</text>
      <text fg={colors.status.warning}>Offline</text>
    </box>
    <text fg={colors.text.secondary}>Configured clients remain editable.</text>
  </box>
)}
```

## 验证入口

- `menu-app.test.tsx` 与 `menu-views.test.tsx` 验证尺寸、焦点、鼠标激活、路由及 WorkspacePicker。
- Session 覆盖选中 History 即加载右栏、切换焦点时不打开会话、混合来源时 `Last session` 唯一、无 TUI 会话时无标签、窄屏同页切换、按所选 ID 打开和删除保护。
- `GatewayModal.test.tsx` 验证离线、空状态、读取错误、开发模式提示与已有 client 的编辑路径。端口只由 Configure 的草稿回调启用。画面和复制文本均无凭据值。
- `WizardApp.test.tsx` 与配置菜单测试验证 Provider 预设、自定义 ID、Jev 和 LLM 字段、Apply 与 Cancel 的草稿语义，以及凭据遮罩、保存与留空保留已有值的行为。
- `configure-view.test.tsx` 与 `backup-view.test.tsx` 验证空态与预览文案、保存/恢复的确认和取消。若调整 Modal 的可选边框，复用 `Modal.test.tsx` 验证默认样式与页面骨架样式。
- Configure 验证三个右栏设置的 `Enter/→`、Apply、取消和主题预览，Providers/Gateway 从原项返回，Save 确认期间底层不处理按键。`wizard-chrome.test.tsx` 验证首次配置仍使用原向导外壳。
- 检查菜单、表单和全宽预览三类字符帧。重点检查长标题/路径截断、错误行不遮挡输入、确认层进出时的焦点隔离，以及 C、W、Del 只在适用的入口生效。

```bash
bun test src/packages/config-tui/src src/packages/tui-kit/src/modal
bun run --cwd src/packages/config-tui typecheck
```
