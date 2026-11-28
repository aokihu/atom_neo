# Atom Neo — TUI Modal 组件

> **Purpose**: TUI 通用浮层组件 — 标题栏 + 自定义内容 + 统一 ActionBar，支持键盘导航、屏幕定位、以及基于锚点对象的「两参考点」对齐定位，用于确认框/对话框/命令面板等场景。

---

## 概览

`Modal` 是位于 `src/packages/tui-kit/src/modal/` 的可复用浮层组件，由 `@atom-neo/tui`（聊天界面）与 `@atom-neo/config-tui`（配置向导）共享。它独立于 chat store，UI 状态由调用方局部持有。它在屏幕上以绝对定位覆盖整个终端区域，并通过全局键盘订阅接管按键，打开期间底部 `InputBar` 释放焦点。

```
┌──────────────────────────────────────────────┐  ← 全屏 overlay (zIndex 1000)
│                                                │
│        ┌────────────────────────────┐          │
│        │ Title                       │ ← title  │
│        ├────────────────────────────┤          │
│        │ children ...               │ ← content│
│        │                            │          │
│        ├────────────────────────────┤          │
│        │        [ Cancel ]  [ OK ]  │ ← ActionBar
│        └────────────────────────────┘          │
│                                                │
└──────────────────────────────────────────────┘
```

Modal 面板始终使用主题 `border.default` 的单线边框。ActionBar 与内容区之间保留 1 行间隔。Action 按钮统一使用 `paddingX=1`、`paddingY=0`，不设置 margin。按钮内容区最小宽度按文字长度奇偶决定：偶数长度为 5，奇数长度为 6；如果该宽度与文字长度之差为奇数，自动补 1 格，使文字在字符网格中真正水平居中。只有选中且 ActionBar 聚焦的按钮显示 `accent.brand` 边框与 `decoration.subtle` 背景；未选中按钮的边框颜色与面板背景 `bg.popup` 相同，视觉上不显示边框，但保留相同尺寸与间距，避免切换选择时布局跳动。

## 组件构成

实现位于 `src/packages/tui-kit/src/modal/`：

| 文件 | 职责 |
|------|------|
| `types.ts` | 类型定义：`ModalProps` / `ModalAction` / `ModalPlacement` / `ModalChrome` 等 |
| `Modal.tsx` | 主组件：定位计算、键盘订阅、布局渲染、`hint` / `chrome` |
| `ModalActionBar.tsx` | 底部按钮条，按 `selectedIndex` 高亮当前选项 |
| `index.ts` | 统一导出入口 |

两个使用方只保留薄包装：

- `src/packages/tui/src/components/modal/index.ts` 直接 re-export `@atom-neo/tui-kit`（兼容既有 `./modal` 导入）。
- `src/packages/config-tui/src/modal/index.tsx` 包装 `Modal` 并固定 `chrome="bordered"`，保持向导的边框外观。

## API — `ModalProps`

| 属性 | 类型 | 说明 |
|------|------|------|
| `open` | `boolean` | 是否显示，`false` 时返回 `null` |
| `title` | `string?` | 标题栏文本，省略则不渲染标题栏 |
| `breadcrumb` | `string?` | 可选父级上下文，渲染在标题行下方；不自动读取 context，长文本单行截断 |
| `width` | `number` | 宽度，默认 `60`，自动夹紧到 `[20, screenWidth-screenMargin]` |
| `screenMargin` | `number?` | 夹紧宽度时保留的屏幕水平边距，默认 `4`；Config discard 确认在窄屏使用 `2` 以完整显示标题 |
| `height` | `number?` | 高度，省略则按内容自适应 |
| `placement` | `ModalPlacement` | 无锚点时的屏幕定位，默认 `center`（`center`/`top`/`bottom`） |
| `anchorRect` | `ModalAnchorRect?` | **锚点对象**矩形 `{x,y,width,height}`（屏幕坐标）。提供后启用两参考点对齐定位 |
| `anchorPosition` | `ModalAnchorPoint?` | 锚点对象**上**的参考点（9 点之一），默认 `bottom-left` |
| `position` | `ModalAnchorPoint?` | Modal **自身**用于贴合锚点的参考点（9 点之一），默认 `top-left` |
| `offset` | `{ x?: number; y?: number }?` | 间距：在对齐点基础上偏移 Modal（`x` 正右、`y` 正下），默认 `{0,0}` |
| `matchAnchorWidth` | `boolean?` | 令 `Modal.width = anchorRect.width`（与锚点等宽，如命令面板满输入框宽） |
| `actions` | `ModalAction[]` | 底部按钮列表，默认 `[]` |
| `defaultActionKey` | `string?` | 初始选中的按钮 `key` |
| `children` | `ReactNode?` | 自定义内容区 |
| `zIndex` | `number` | 层级，默认 `1000` |
| `focusRef` | `Ref<BoxRenderable>?` | 可选。传入时 Modal 面板变为可聚焦节点，供 App 显式转移焦点 |
| `onAction` | `(key, action) => void` | 触发某个按钮时回调 |
| `onClose` | `() => void` | Esc 关闭时回调 |
| `listLength` | `number?` | 列表模式：可选项数量，提供后启用 ↑/↓/Enter 列表导航 |
| `selectedListIndex` | `number?` | 列表模式：当前选中项下标（受控，默认 `0`） |
| `onListNavigate` | `(index) => void` | 列表模式：↑/↓ 导航回调（已自动环绕） |
| `onListActivate` | `(index) => void` | 列表模式：Enter 激活当前项回调 |
| `interactive` | `boolean` | 默认 `true`；为 `false` 时忽略 Modal 键盘（表单自行处理按键） |
| `titlePadding` | `number` | 标题内边距，默认 `1` |
| `contentPaddingX` | `number` | 内容水平内边距，默认 `1` |
| `hint` | `string?` | 在 ActionBar 下方渲染的灰色提示行；默认按可用宽度正常换行 |
| `hintTruncate` | `boolean?` | 默认 `false`；为 `true` 时 hint 单行截断。MenuScreen 使用自身预截断 hint，不依赖该开关 |
| `chrome` | `"plain" \| "bordered"` | 默认 `plain`（聊天 TUI 样式）；`bordered` 为配置向导样式。两者均使用单线边框，`bordered` 额外调整标题内边距与垂直定位 |

### `ModalAction`

| 属性 | 类型 | 说明 |
|------|------|------|
| `key` | `string` | 唯一标识，回调据此分发 |
| `label` | `string` | 显示文本 |
| `role` | `"confirm" \| "cancel" \| "destructive"` | 语义角色 |
| `variant` | `"normal" \| "primary" \| "danger"` | 视觉样式 |
| `disabled` | `boolean?` | 禁用，跳过选中与触发 |

## 定位

### 无锚点：`placement`（屏幕相对）

未提供 `anchorRect` 时，按 `placement` 相对屏幕定位（确认框/对话框用）：

| 取值 | 行为 |
|------|------|
| `center` | 屏幕水平居中，垂直约 1/3 处 |
| `top` | 顶部 |
| `bottom` | 底部 |

### 有锚点：两参考点对齐（`anchorRect` + `anchorPosition` + `position`）

提供 `anchorRect`（锚点对象矩形，屏幕坐标）后启用：Modal 的 `position` 参考点 **重合** 到锚点对象的 `anchorPosition` 参考点上；再叠加 `offset` 间距。这与 CSS Anchor Positioning / floating-ui 的模型一致。

**9 个参考点 `ModalAnchorPoint`**（`anchorPosition` 与 `position` 共用）：

```
   top-left ──── top ──── top-right
       │                      │
     left       center      right
       │                      │
 bottom-left ── bottom ── bottom-right
```

**对齐公式**（屏幕坐标，`f.h ∈ {0,.5,1}` 左/中/右，`f.v ∈ {0,.5,1}` 上/中/下）：

```
锚点目标点  ax = anchor.x + f.h(anchorPosition) * anchor.width  + offset.x
           ay = anchor.y + f.v(anchorPosition) * anchor.height + offset.y
Modal 用 position 的参考点贴到 (ax, ay)：
  position 左→设 left，右→设 right，中→ left = ax - W/2
  position 上→设 top， 下→设 bottom，中→ top  = ay - H/2
```

> 用 `right`/`bottom` 锚定时无需已知 Modal 宽/高（可自适应内容向左/上生长）；`matchAnchorWidth` 时 `W = anchor.width`。

**示例（命令面板：覆盖在底部输入区、左对齐、满输入框宽）**

- `anchorObject = UserInput`，`anchorPosition = "bottom-left"`，`position = "bottom-left"`，`matchAnchorWidth`

```
 ┌───────────────────────────┐
 │ Commands                  │  ← Modal 向上生长
 │  ▸ /clear                 │
 │    /quit                  │
 ●═══════════════════════════╝  ● = 两者的 bottom-left 点重合
 ║ > type a message...       ║  ← UserInput（被覆盖，打开期间失焦）
 ╚═══════════════════════════╝
```

## 键盘交互

Modal 有两种交互模式，由是否传入 `listLength` 决定：

**ActionBar 模式（默认，确认框/对话框）**

| 按键 | 行为 |
|------|------|
| `Esc` | 调用 `onClose`，关闭 Modal |
| `Enter` | 触发当前选中的 Action（`onAction`） |
| `Tab` / `→` | 选中下一个可用 Action（跳过 `disabled`） |
| `←` | 选中上一个可用 Action |

**列表模式（传入 `listLength` 时，菜单/选择器）**

| 按键 | 行为 |
|------|------|
| `Esc` | 调用 `onClose` |
| `↑` / `↓` | `onListNavigate(下标)`，自动环绕，并把焦点交回列表 |
| `Enter` | 列表焦点时 `onListActivate(当前下标)`；ActionBar 焦点时 `onAction` |
| `Tab` / `→` / `←` | 先把焦点移到 ActionBar，**不移动列表选择** |
| ActionBar 已聚焦时 `←` / `→` / `Tab` | 循环 Action（跳过 `disabled`） |

> 列表模式与 ActionBar 可同时存在：首次 `Tab`/`←`/`→` 只切换焦点，之后左右键才在 Action 之间移动，避免一次按键同时改变列表与按钮选择。

**焦点模型**：Modal 通过 `@opentui/react` 的全局 `useKeyboard` 订阅按键；打开期间 App 给 `InputBar` 传入 `disabled` 并显式 `blur()` 输入框。TUI 传入 `focusRef` 时，Modal 面板本身成为 OpenTUI 的 focused renderable，列表项或 ActionBar 高亮表示 Modal 内的焦点。关闭后 App 调用输入框 `focus()`，恢复文本光标。`config-tui` 不传 `focusRef`，继续由表单自身的 `textarea` 持有焦点。

**`interactive={false}`**：跳过 Modal 的键盘订阅，由 Modal 内的表单组件处理 `Enter`/`Esc`。配置向导的 `FieldInput` 与 `SecretFieldInput` 使用该模式，避免 Modal 与输入框同时消费按键。`SecretFieldInput` 只把原始值保存在组件状态，界面固定渲染 `••••••`；不得改用会回显内容的 textarea 处理 secret。

**状态重置**：`open` 变为 `true`、`defaultActionKey` 变化或 Action 集合变化时，`selectedIndex` 会重置为 `findInitialIndex` 的结果；打开/关闭都会清除 ActionBar 焦点。

初始选中项规则（`findInitialIndex`）：`defaultActionKey` → 首个 `confirm`/`primary` → 首个未禁用项。

## 命令面板（Command Palette）

> **状态：未接线。** `src/packages/tui/src/components/CommandPalette.tsx` 组件仍保留（代码审查禁区，暂不删除），但当前 `App` 没有 `paletteOpen` / `paletteSeed` / `anchorRef` 状态，也没有挂载它。输入 `/` 时由 `InputBar` 内联渲染 `CommandMenu`（`src/packages/tui/src/components/CommandMenu.tsx`）。

`CommandPalette` 的设计基于 Modal 列表模式 + 锚点对齐；如果后续启用，入口应由 `InputBar` 的 `/` 触发，状态由 `components/App.tsx` 局部持有，打开期间 `InputBar` 禁用。当前实际行为以 `InputBar.tsx` 为准。

## 使用示例

`App.tsx` 中以局部 `useState` 持有 Modal 状态（不进 chat store），`/clear` 与退出改为确认框：

```tsx
const [activeModal, setActiveModal] = useState<ActiveModal>(null);
const modalActions: ModalAction[] = [
  { key: "cancel", label: "Cancel", role: "cancel" },
  { key: "ok", label: "OK", role: "confirm", variant: "primary" },
];

<InputBar /* ... */ onQuit={handleQuit} disabled={activeModal !== null} />

{activeModal && (
  <Modal
    open
    title={activeModal.kind === "confirm-clear" ? "Clear conversation?" : "Exit Atom Neo?"}
    placement="center"
    width={56}
    actions={modalActions}
    defaultActionKey="cancel"
    onClose={closeModal}
    onAction={(key) => { /* cancel / clearMessages / onQuit */ }}
  >
    <text>...</text>
  </Modal>
)}
```

## 设计约束

- Modal 状态属 UI 状态，放在 `App.tsx` 局部，**不进 chat store**。
- 主题、Modal、表单/列表行组件统一由 `@atom-neo/tui-kit` 提供；`tui` 与 `config-tui` 不再各自维护调色板或 Modal 实现。
- **布局间距以 1 个单位为基准**：面板底部/两侧内边距为 1、`paddingTop={0}`（标题贴紧顶部边框）；标题用底部分隔线紧贴文字，内容无额外内边距，避免间距叠加。
- 复用现有 `theme.colors`，不引入新颜色体系。
- 当前命令菜单由 `InputBar` 内联复用 `CommandMenu` 渲染与 `matchCommands` 过滤；`/help`、`/compact` 行为保持不变。`CommandPalette` 尚未接线。
- 仅在 `open` 时拦截按键；关闭后 App 显式恢复 `InputBar` 焦点。

## API Key 无效错误框

模型 Provider 返回 HTTP 401 时，Core 通过 `event.task.failed` 发送稳定错误码
`API_KEY_INVALID`。`useChat` 不把该错误追加为普通 Chat Message，而是通知 `App.tsx` 打开：

```
┌──────────────────────────────────────────────────────┐
│ API Key Invalid                                      │
├──────────────────────────────────────────────────────┤
│ The configured API key was rejected by the model     │
│ provider. Update it and restart Atom Neo.             │
├──────────────────────────────────────────────────────┤
│                                               [ OK ] │
└──────────────────────────────────────────────────────┘
```

- 仅提供 `OK` Action，`Enter` 或 `Esc` 均可关闭；
- Modal 打开期间 `InputBar` 禁用；
- 不显示被拒绝的 Key、Provider 响应体或其他敏感配置；
- 只有 `API_KEY_INVALID` 使用 Modal，其他任务错误保持原有消息展示。

## Tool 执行详情

Tool Group 执行中继续显示 Conversation 内的实时进度 Block。当前 User Turn 的 Tool
全部完成后，Block 从消息流中移除，并在该轮最后一个可用的 Thought 行显示：

```text
THOUGHT 5s  │  TOOLS 5/5 ▼
```

点击 `TOOLS 5/5 ▼`，或在摘要获得焦点后按 Enter，打开居中的 Tool 详情 Modal。
Modal 展示每个 Tool 的 `OK` / `ERR` 状态、名称、输入与结果摘要；`Esc` 或 `Close`
关闭。Modal 状态继续由 `App.tsx` 持有，打开期间禁用 `InputBar`，不写入 Chat Store。
