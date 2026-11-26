# Atom Neo — OpenTUI 视觉增强关系图

> 项目：`atom_neo`
> 日期：2026-11-24
> 开发目标：`opentui_visual_enhancement`
> 状态：**M1–M5 已实施；M6 跳过（非零风险）**。
>
> 计划见 [plan](./atom_neo_2026-11-24_opentui_visual_enhancement_plan.md)；
> 文件与代码见 [code_and_file](./atom_neo_2026-11-24_opentui_visual_enhancement_code_and_file.md)。

---

## 1. 当前 vs 目标

### 当前

```text
┌──────────────────────────────────────────────┐
│ MenuScreen                                   │
│  ├─ MenuStatus（文本）                       │
│  ├─ SelectableRow × 10（手写窗口）           │
│  ├─ MenuPreviewPane（文本）                  │
│  └─ hint                                     │
└──────────────────────────────────────────────┘

问题：
- 手写滚动/选中/焦点
- 无鼠标/hover
- 无富内容
- 无进度/终端集成
```

### 目标

```text
┌──────────────────────────────────────────────┐
│ MenuScreen                                   │
│  ├─ MenuStatus（状态 chip）                  │
│  ├─ MenuSelect（原生 Select）                │
│  ├─ MenuScroll（ScrollBox）                  │
│  ├─ MenuPreview / Diff / Code / Markdown     │
│  └─ hint                                     │
└──────────────────────────────────────────────┘

增强：
- 原生选择/滚动/焦点/鼠标
- Diff / Code / Markdown
- ASCIIFont Home
- 进度 / Program Status / Notifications
```

---

## 2. 模块依赖

```text
src/packages/config-tui/src/menu/
  menu-frame.tsx
    ├─ menu-select.tsx ──► @opentui/react <select>
    ├─ menu-scroll.tsx ──► @opentui/react <scrollbox>
    ├─ menu-tabs.tsx ────► @opentui/react <tab-select>
    ├─ menu-preview.tsx ─► text / status chips
    └─ menu-actions.ts (bootstrap)

  home-dashboard.tsx
    ├─ <ascii-font>
    └─ status chips / quick cards

  configure-view.tsx
    ├─ menu-select.tsx
    ├─ menu-tabs.tsx
    └─ config-diff.ts ──► <diff>

  history-view.tsx
    ├─ menu-tabs.tsx
    ├─ menu-select.tsx
    └─ menu-scroll.tsx

  backup-view.tsx
    ├─ config-diff.ts
    └─ <diff>

  core-server-view.tsx
    └─ progress/spinner

  components/GatewayModal.tsx
    ├─ menu-select.tsx
    ├─ menu-scroll.tsx
    └─ <code>

  components/ProvidersModal.tsx
    └─ menu-select.tsx / <scrollbox>

  components/ThemeModal.tsx
    └─ status chips / swatches
```

### 约束

- `menu-select` / `menu-scroll` / `menu-tabs` 是唯一封装点。
- 不在多个页面重复写 Select/ScrollBox 行为。
- 不复制 Gateway/Backup/Config 业务逻辑。
- 所有 OpenTUI 原生组件通过统一的 `@atom-neo/tui-kit` 主题读取颜色。

---

## 3. 交互数据流

### 3.1 列表选择 → preview

```text
MenuSelect
  │  ↑/↓ / wheel / Shift+↑↓
  ▼
onSelectionChange(index)
  │
  ▼
MenuScreen setSelected(index)
  │
  ▼
preview(item)
  │
  ├─ MenuPreview（普通）
  ├─ <diff>（Configure Save）
  ├─ <code>（Gateway diagnostics）
  └─ <markdown>（Help/About）
```

### 3.2 Save & Exit Diff

```text
ConfigureView
  │  Save & Exit
  ▼
config-diff.ts
  │  before/after 白名单
  ▼
<diff> 预览
  │
  ├─ Cancel ──► 回 Configure
  └─ Confirm
        │
        ▼
     commit()
        │
        ▼
     Config saved
        │
        ▼
     Program Status done
```

### 3.3 Backup Import Diff

```text
Backup Import
  │  选择归档 + 密码
  ▼
planImport()
  │
  ▼
config-diff.ts / env key diff
  │
  ▼
<diff> 预览
  │
  ├─ Cancel ──► 不写
  └─ Confirm ──► applyImport()
```

### 3.4 长任务进度

```text
Core Start / Gateway Reload / Backup
  │
  ▼
Progress state (idle/working/blocked/done/error)
  │
  ├─ spinner / progress bar
  ├─ setProgramStatus()
  └─ triggerNotification() on done/error
```

---

## 4. 阶段 DAG

```text
M1 原生选择/滚动
  │
  ├──────────────┬──────────────┐
  ▼              ▼              ▼
M2 Home 甲板   M3 Diff 预览   M4 富诊断/进度
  │              │              │
  └──────────────┴──────┬───────┘
                        ▼
                  M5 终端集成
                        │
                        ▼
                  M6 可选增强
```

依赖：

- M2/M3/M4 都依赖 M1 的 `MenuSelect` / `MenuScroll`。
- M5 依赖 M4 的状态模型。
- M6 独立，可延后。

---

## 5. 状态与颜色

```text
Core/Gateway:
  ● online    status.success
  ○ offline   status.warning / muted
  ◐ starting  accent.brand + spinner
  ✕ error     status.error

Task:
  idle        muted
  working     accent.brand + progress
  blocked     warning
  done        success
  error       error
```

规则：

- 顶部 MenuStatus 是 workspace/Core/Gateway 的唯一来源；Home dashboard 不再重复状态 chip。
- 与现有 `Gateway: offline  Core: online` 文案兼容。
- Program Status 只在长任务期间更新，不每次按键更新。
- 所有 Program Status 报告带 `id: "atom"`；`clear` 也带同一 id，只清理 Atom 记录。

---

## 6. 布局退化

```text
100+ 列
  ├─ Home: ASCIIFont + 2 行留白 + 竖向卡片（卡片间 1 行空白；无 Select/preview）
  ├─ Configure: 列表 + Diff 预览
  └─ History: 表格/多列 + preview

80–99 列
  ├─ Home: 普通标题 + 卡片独占导航
  ├─ Configure: 列表 + preview
  └─ 隐藏 description/表格多余列

64–79 列
  ├─ Home: 原生 Select 列表（无卡片）
  ├─ Configure: 单列 + 内联 detail
  └─ 隐藏 preview

<64 列
  ├─ 纯单列
  ├─ 隐藏 ASCIIFont / cards / description / preview
  └─ 标题/状态/hint 单行截断
```

所有宽度使用：

- shared `stringWidth`
- `truncateByWidth`
- `truncateMiddle`

---

## 7. 风险热区

| 区域 | 风险 | 缓解 |
|---|---|---|
| MenuSelect | 与 Modal 键盘/Enter/Esc 冲突 | M1 试点；保留 MenuScreen 键盘测试 |
| ScrollBox | 焦点/滚动嵌套 | 统一焦点上下文；PTY |
| Diff | secret 泄漏 | 白名单字段；env 只显示 key |
| ASCIIFont | 窄屏挤压 | 仅 >=100 列 |
| Program Status | 终端不支持 | 能力检测，失败静默 |
| Notifications | tmux/tmux passthrough | 只做 best-effort；不阻塞 |
| TextTable | React 0.8.4 不可用 | M6，Core renderable |
| QR | 额外依赖 | M6 可选 |
| split-footer | 大范围改 chat | 独立计划 |
