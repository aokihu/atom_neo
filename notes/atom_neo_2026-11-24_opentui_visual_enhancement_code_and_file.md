# Atom Neo — OpenTUI 视觉增强文件与代码

> 项目：`atom_neo`
> 日期：2026-11-24
> 开发目标：`opentui_visual_enhancement`
> 状态：**M1–M5 已实施；M6 跳过（非零风险）**。
>
> 计划见 [plan](./atom_neo_2026-11-24_opentui_visual_enhancement_plan.md)；
> 关系图见 [graph](./atom_neo_2026-11-24_opentui_visual_enhancement_graph.md)。

---

## 1. 能力矩阵（OpenTUI 0.8.4）

| 能力 | React | Core | 本计划使用 |
|---|---|---|---|
| Select | `<select>` | `SelectRenderable` | M1 |
| TabSelect | `<tab-select>` | `TabSelectRenderable` | M1 / M6 |
| ScrollBox | `<scrollbox>` | `ScrollBoxRenderable` | M1 |
| Diff | `<diff>` | `DiffRenderable` | M3 |
| Code | `<code>` | `CodeRenderable` | M4 |
| Markdown | `<markdown>` | `MarkdownRenderable` | M4 |
| ASCIIFont | `<ascii-font>` | `ASCIIFontRenderable` | M2 |
| TextTable | ✗ | `TextTableRenderable` | M6 |
| ScrollBar | ✗ | `ScrollBarRenderable` | M6 |
| Slider | ✗ | `SliderRenderable` | 不使用 |
| QR code | 需 `@opentui/qrcode/react` | `@opentui/qrcode` | M6 可选 |
| Program Status | renderer API | renderer API | M5 |
| Notifications | renderer API | renderer API | M5 |
| Timeline | Core API | Core API | M4 可选 |

说明：React 0.8.4 的自动组件注册包含 `select`、`tab-select`、`scrollbox`、`diff`、`code`、`markdown`、`ascii-font`。

---

## 2. 文件影响面

| 文件 | 动作 | 说明 |
|---|---|---|
| `src/packages/config-tui/src/menu/menu-select.tsx` | 新建 | 原生 Select 封装：options/description/scroll/focus/mouse |
| `src/packages/config-tui/src/menu/menu-scroll.tsx` | 新建 | ScrollBox 封装：sticky/wheel/page keys |
| `src/packages/config-tui/src/menu/menu-tabs.tsx` | 新建 | TabSelect 封装：分区/过滤 |
| `src/packages/config-tui/src/menu/menu-frame.tsx` | 修改 | 使用 MenuSelect；保留 preview/键盘/Esc/Del |
| `src/packages/config-tui/src/menu/menu-home.tsx` | 修改 | 接入 Home Dashboard |
| `src/packages/config-tui/src/menu/home-dashboard.tsx` | 新建 | ASCIIFont + 竖向快捷卡片（label + detail） |
| `src/packages/config-tui/src/menu/history-view.tsx` | 修改 | TabSelect 过滤 + ScrollBox + 状态列 |
| `src/packages/config-tui/src/menu/core-server-view.tsx` | 修改 | 进度/spinner/状态 chip |
| `src/packages/config-tui/src/menu/backup-view.tsx` | 修改 | Import Diff 预览 + 进度 |
| `src/packages/config-tui/src/menu/configure-view.tsx` | 修改 | Save & Exit Diff 预览入口 |
| `src/packages/config-tui/src/components/GatewayModal.tsx` | 修改 | MenuSelect + ScrollBox + Code diagnostics |
| `src/packages/config-tui/src/components/ThemeModal.tsx` | 修改 | 色块/状态 chip（保持现有行为） |
| `src/packages/config-tui/src/menu/config-diff.ts` | 新建 | 配置 diff 生成（白名单字段） |
| `src/packages/config-tui/src/menu/config-diff.test.ts` | 新建 | theme/provider/port/env key 测试 |
| `src/packages/config-tui/src/menu/menu-frame.test.ts` | 修改 | Select/ScrollBox 键盘/窄屏 |
| `src/packages/config-tui/src/menu/menu-app.test.tsx` | 修改 | Home/Configure/History 帧测试 |
| `src/packages/config-tui/src/menu/menu-views.test.tsx` | 修改 | 列表/滚动/状态 |
| `src/packages/config-tui/src/components/GatewayModal.test.tsx` | 修改 | 原生列表/Code/日志 |
| `src/packages/tui/src/components/App.tsx` | 修改 | Program status / notifications / title（M5） |
| `src/packages/tui/src/components/ChatView.tsx` | 可选 | M6 split-footer 试点 |
| `src/packages/tui/src/components/Sidebar.tsx` | 可选 | 状态 chip / progress（M4） |
| `src/packages/config-tui/README.md` | 修改 | 新组件/测试清单 |
| `src/packages/config-tui/src/menu/README.md` | 修改 | menu-select/menu-scroll/menu-tabs |
| `docs/tui-interface.md` | 修改 | 新交互规范 |
| `docs/subsystems/startup-menu.md` | 修改 | Home/Configure/History 视觉更新 |
| `docs/subsystems/first-run-wizard.md` | 修改 | Diff/Save 语义（如复用） |

不新增：
- 不新增全局状态库
- 不复制 Select/ScrollBox 行为
- 不修改 Gateway/Backup/Core 后端契约

---

## 3. M1 — MenuSelect / MenuScroll

### 3.1 `menu-select.tsx`

```tsx
import type { ReactNode } from "react";

export type MenuSelectOption = {
  key: string;
  label: string;
  description?: string;
  detail?: string;
};

export type MenuSelectProps = {
  options: MenuSelectOption[];
  selected: number;
  onSelect: (index: number, option: MenuSelectOption) => void;
  onActivate: (index: number, option: MenuSelectOption) => void;
  height?: number;
  focused?: boolean;
  showDescription?: boolean;
};
```

实现要点：

- 使用 React `<select>`（或 `SelectRenderable` 通过 `useRenderer`）
- `options` 映射为 `{ name, description, value: key }`
- `selectedIndex={selected}`
- `onSelectionChange` → `onSelect`
- `onSelect`/Enter → `onActivate`
- `showScrollIndicator`
- `wrapSelection`
- `fastScrollStep={5}`
- 焦点样式：
  - `focusedBackgroundColor`
  - `selectedBackgroundColor`
  - `selectedTextColor`
- 窄屏：
  - `< 64` 列隐藏 description
  - 列表高度不足以容纳时由 Select 内部滚动

### 3.2 `MenuScreen` 接入

```tsx
<MenuSelect
  options={items.map(item => ({
    key: item.key,
    label: item.label,
    description: item.detail,
  }))}
  selected={bounded}
  onSelect={(index) => setSelected(index)}
  onActivate={(index) => {
    const item = items[index];
    if (item) onSelect(item.key);
  }}
  height={Math.min(10, items.length)}
  showDescription={!split}
/>
```

删除：

- `maxVisible`
- `windowStart`
- `visibleItems`
- `SelectableRow` 列表渲染
- `x-y of n` 手工计数

保留：

- `preview` 右栏
- `MenuStatus`
- error/notice
- `useKeyboard` 的 Del/Esc 处理
- 长文本截断 helper

### 3.3 `menu-scroll.tsx`

```tsx
export function MenuScroll({ children, height, sticky = false }: {
  children: ReactNode;
  height?: number;
  sticky?: boolean;
}) {
  return (
    <scrollbox
      flexGrow={1}
      height={height}
      stickyScroll={sticky}
      stickyStart="bottom"
      focusable
    >
      {children}
    </scrollbox>
  );
}
```

用于：

- Configure 右栏 diff/详情
- History 长列表
- Gateway diagnostics/logs
- Backup 文件预览

---

## 4. M2 — Home Dashboard

### 4.1 `home-dashboard.tsx`

```tsx
export function HomeDashboard({ items, width, height }: {
  items: MenuItem[];
  width: number;
  height: number;
}) {
  return (
    <box flexDirection="column" flexShrink={0}>
      {width >= 100
        ? <ascii-font text="ATOM NEO" font="tiny" color={/* accent */} />
        : <text fg={/* accent */}>ATOM NEO</text>}
      <box flexDirection="column" marginTop={1}>
        <QuickCard label="Session" detail="Chat · History" />
        <QuickCard label="Gateway" detail="Clients · Port" />
        <QuickCard label="Configure" detail="Providers · Theme" />
        <QuickCard label="Backup" detail="Export · Import" />
        <QuickCard label="Quit" detail="Close Atom Neo" />
      </box>
    </box>
  );
}
```

`MenuScreen` 的 `brandTitle` 默认为 `true`；Home 在 `>=80` 列传 `brandTitle={false}` 并隐藏 Select/preview，使 dashboard 品牌成为唯一品牌。卡片纵向排列、占满宽度，卡片之间 1 行空白；`height >= 32` 使用 label + detail 两行卡片，24/26 行使用单行 `label · detail`。品牌与第一张卡片之间保留 2 行留白。Home 正常高度传入 `panelHeight={27}`，24/26 行沿用紧凑 shell。顶部 MenuStatus 已显示 workspace/Core/Gateway，不再放重复状态 chip。

规则（最终实现）：

- ASCIIFont 只在 `width >= 100` 显示；80–99 显示普通 `ATOM NEO`
- `>=80` QuickCards **竖向独占导航**（Session / Gateway / Configure / Backup / Quit），卡片之间 1 行空白；正常高度 label + detail 两行，24/26 行单行紧凑；隐藏 Select 与 preview
- `<80` 隐藏 QuickCards，保留原生 Select（含 Quit）
- 顶部 MenuStatus 已显示 workspace/Core/Gateway，dashboard 不再重复状态 chip
- 快捷卡片支持 ↑/↓/Enter、hover 选中、mouse click 激活
- 最近会话/备份摘要为可选，未实现，避免阻塞首屏

---

## 5. M3 — Diff 预览

### 5.1 `config-diff.ts`

```ts
export type ConfigDiffInput = {
  before: Record<string, unknown>;
  after: Record<string, unknown>;
};

export function buildConfigDiff(input: ConfigDiffInput): string {
  // 只比较白名单：
  // tui.theme
  // providerProfiles.*
  // providers.<id>.apiKeyEnv / models / thinking / baseUrl / contextLimit
  // decisionMode.prediction / postConversation / continuation
  // gateway.port / gateway.clients.<id> 的 id、package id@version 或 directory、stdio
  // transport.maxOutputTokens
  // baseUrl 去 username/password/query/hash；env 只显示 key
}
```

安全规则：

- 不输出 `apiKey` / `secret` / `.env` value
- `.env` 只显示 key 是否新增/删除
- 无变化返回空字符串

### 5.2 Save & Exit

```tsx
const [diff, setDiff] = useState<string>();

if (diff) {
  return (
    <Modal title="ATOM NEO · SAVE & EXIT" width={96} height={22}>
      <diff diff={diff} view="unified" showLineNumbers />
      <Actions ... />
    </Modal>
  );
}
```

行为：

- 有变化：先显示 diff → Confirm → commit
- 无变化：直接 commit 或显示 Saved
- Cancel：回到 Configure
- Secret 不进入 diff

### 5.3 Backup Import

- `planImport` 后生成 config/env diff
- 显示 diff → Confirm → apply
- `merge` / `replace` 的差异在 diff 标题中标注

---

## 6. M4 — 富诊断与进度

### 6.1 Gateway diagnostics

```tsx
<code
  content={diagnostics.map(formatEvent).join("\n")}
  filetype="json"
  syntaxStyle={syntaxStyle}
  streaming
  width="100%"
  height={14}
/>
```

- 诊断列表用 `MenuScroll`
- `check` / `logs` 支持选择/复制
- 失败事件用状态 chip/颜色

### 6.2 进度

```tsx
function ProgressBar({ value }: { value: number }) {
  const filled = Math.round(value / 10);
  return <text>{`${"█".repeat(filled)}${"░".repeat(10 - filled)} ${value}%`}</text>;
}
```

用于：

- Core start/stop
- Gateway install/reload
- Backup export/import
- Gateway package download（如有进度事件）

没有真实进度时使用 spinner + 状态文本，不伪造百分比。

### 6.3 动画

- 用 `Timeline` 做 1–2 个短过渡：
  - 选中行背景
  - 面板切换
- 不做全局逐帧动画
- 低性能终端可关闭

---

## 7. M5 — 终端集成

### 7.1 Program Status

```ts
renderer.setProgramStatus({
  id: "atom",
  state: "working",
  app: "atom",
  title: "Gateway reload",
  message: "Reloading telegram-main",
});
```

所有状态（含 clear）都必须带 `id: "atom"`；`clear` 只删除 Atom 记录，不能影响其他程序。没有真实进度时不传 `progress`。

状态：

- idle
- working
- blocked
- done
- error
- clear

### 7.2 Notifications

```ts
renderer.triggerNotification("Backup finished", "ATOM NEO");
```

只在：

- 长任务完成/失败
- Backup 完成
- Core 停止
- Gateway reload 失败

不用于每次按键/每次保存。

### 7.3 Terminal title

```ts
renderer.setTerminalTitle(`ATOM NEO · ${page} · ${workspace}`);
```

### 7.4 Clipboard

- 复制 sessionId
- 复制 workspace 路径
- 复制诊断日志/diff
- 使用 OpenTUI selection/clipboard，不自己实现

---

## 8. M6 — 可选

### 8.1 TextTable

- 仅 Core renderable，需要 `useRenderer` 手动实例化或封装。
- 用于 History/Gateway 表格；如果风险高，保持 M1 的 Select + 右侧预览。

### 8.2 QR

```bash
bun add @opentui/qrcode
```

仅在未来 Gateway 支持扫码配对时接入；当前不作为默认依赖。

### 8.3 split-footer

- 仅 Chat TUI，独立计划
- 目标：输出进入终端 scrollback，输入固定底部
- 需要重新评估 chat layout、复制、搜索、滚动

---

## 9. 测试矩阵

### 9.1 单元/渲染

- `menu-select`：
  - ↑/↓、Shift+↑/↓
  - Enter 激活
  - 选中背景/描述
  - 空列表
  - 窄屏隐藏 description
- `menu-scroll`：
  - 滚轮/PageUp/PageDown/Home/End
  - sticky bottom
  - 长内容不溢出
- Home：
  - 100/64/40 ASCIIFont 显示/隐藏
  - 快捷卡片 Enter
- Configure：
  - diff 生成
  - 无变化直接保存
  - secret 不出现
  - Cancel 不写
- History/Gateway：
  - 长列表滚动
  - 状态列
  - 诊断 Code
- Program status/notification：
  - mock renderer
  - 不支持时不抛错

### 9.2 PTY

- 100 列 Home/Configure/History/Gateway
- 64 列单列/隐藏 description
- 40 列标题/状态/hint 单行
- Herdr pane 启动无布局跳动
- 长任务进度可见
- Diff 预览可确认/取消

### 9.3 命令

```bash
bun test
ATOM_RUN_STARTUP_VALIDATION=1 bun test src/bootstrap/startup.integration.test.ts
bun run typecheck
bun run typecheck:node
bun run docs:check
git diff --check
```

---

## 10. 依赖与版本

- 当前 OpenTUI 0.8.4 已支持本计划 M1–M5 的主要组件。
- 不强制升级 OpenTUI；若升级，另开迁移计划。
- `@opentui/qrcode` 只在 M6 可选安装。
- TextTable/ScrollBar/Slider 需要 Core renderable 接入，不在 React 自动组件中。

---

## 11. 回滚策略

- M1 新组件可独立回退到 `SelectableRow` / 手写滚动。
- M3 Diff 可回退为原有 Confirm。
- M5 Program Status/Notifications 均有能力检测，失败静默。
- M6 独立分支/feature flag，不阻塞 M1–M5。

---

## 12. 验收证据

- `git diff --stat`：只涉及本表文件
- 全量测试 0 fail
- PTY 帧：100/64/40
- 手动：
  ```bash
  ./dist/atom menu
  ./dist/atom config
  ./dist/atom config gateway
  ```
- Diff 预览截图/帧
- Herdr pane 启动无水平位移
