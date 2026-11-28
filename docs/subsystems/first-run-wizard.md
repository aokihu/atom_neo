# First-Run Wizard & Config TUI

> **Purpose**: 首次运行向导、MenuApp Configure（embedded WizardApp）与 `atom config` 编辑器的行为规格（OpenTUI 窗口化界面）。
> **Package**: `@atom-neo/config-tui` (`src/packages/config-tui/`)
> **启动方式**: 子进程（`spawnProcess` / `node:child_process`）或独立进程入口，与主进程隔离

`startWizard` 仅支持 `first-run`，返回是否真正保存完成；first-run 取消仍拒绝并非零退出。配置编辑不再走独立 `startWizard("config")`，只通过 `atom config` / MenuApp Configure。MenuApp 的 Configure 直接以 embedded 模式挂载同一 `WizardApp`：不创建独立背景、不嵌套 ThemeProvider；主题通过 `onThemeChange` 驱动外层 MenuApp 即时预览。Configure 菜单页使用 `Save`，保存后停留 Configure；Back/Esc 无修改直接回 Home，有未保存修改时显示 `DISCARD UNSAVED CHANGES?`（Cancel/Discard）。first-run 向导仍使用 `Save & Exit` 并结束向导，退出确认保持 `QUIT WITHOUT SAVING?`（Cancel/Quit）。Configure 菜单页按 `W` 修改当前进程 workspace；确认切换会丢弃未保存设置并从新 workspace 重新加载，取消则保持原 workspace 与 wizard state。

---

## 1. 架构概览

```
src/main.ts (主进程)
  │
  ├── 1-4. CLI → env → config → logger
  │
  ├── 1.5 Early exits
  │     ├─ --wizard → startWizard(sandbox, "first-run") → return
  │     └─ config → MenuApp Configure → embedded WizardApp → return
  │
  ├── 5. isFirstRun(args.sandbox)
  │     ├─ .atom/installed 不存在 → spawnWizard() → 自孵化子进程 (--wizard)
  │     └─ .atom/installed 已存在 → 跳过
  │
  └── 6-9. 现有启动流程继续
```

**设计原则**：

- `@atom-neo/config-tui` 是**独立包**：OpenTUI 渲染器、Modal 组件、主题全部自持，不 import `@atom-neo/tui` 的任何代码；包职责明确（聊天 UI 与向导 UI 分离）
- 与主进程的 OpenTUI 渲染器生命周期完全隔离，避免两个渲染器冲突
- 通信方式为**文件系统**：向导写入 config.json / .env / AGENTS.md / .atom/installed，主进程通过退出码判断成功/失败
- 两种模式共用同一套 Modal 组件与状态逻辑，仅导航编排不同

---

## 2. Package 结构

> Provider 预设、默认模型档位与主题名清单由 `@atom-neo/shared` 的 `config/`
> 统一提供；主题、Modal 与表单/列表行原语来自 `@atom-neo/tui-kit`。
> 本包只保留向导 UI 与 pending 状态机。

```
src/packages/config-tui/
├── package.json            # @atom-neo/config-tui
├── tsconfig.json
└── src/
    ├── index.ts            # export { startWizard, startMenuApp }
    ├── app.tsx             # startWizard：渲染器生命周期 + Ctrl+C/D(EOF) 退出语义
    ├── menu/               # OpenTUI MenuApp；configure-view.tsx 为扁平 Configure
    ├── wizard-logic.ts     # 单一文件：types + pending 状态机 + commit + load + 解析器
    ├── wizard-logic.test.ts
    ├── modal/index.tsx     # 薄包装：tui-kit Modal + chrome="bordered"
    └── components/
        ├── WizardApp.tsx      # 编排：状态机 + 视图栈 + 退出确认；embedded 无背景/无嵌套 ThemeProvider
        ├── ProvidersModal.tsx # provider 列表 + 新增；embedded 使用统一分栏
        ├── ApiKeyModal.tsx    # API Key（明文，仅写入 .env）
        ├── ModelsModal.tsx    # 模型增删 + provider 类型 + 端点或 LLM 参数
        ├── ProfilesModal.tsx  # 三档对话模型映射
        ├── DecisionsModal.tsx # fast 模型与三个判定模式
        ├── ThemeModal.tsx
        ├── GatewayModal.tsx   # 实例列表/诊断/操作/安装/加载/打包
        ├── GatewayInstanceForm.tsx # manifest.config 编辑（secret 遮罩）
        ├── SecretFieldInput.tsx    # 固定宽度 secret 输入
        ├── ProjectModal.tsx   # 项目描述（仅 first-run）
        └── ConfirmModal.tsx   # 摘要确认
```

### 依赖

| 依赖 | 用途 |
|------|------|
| `@opentui/core` / `@opentui/react` | 终端渲染与 React 绑定 |
| `react` | 组件 |

---

## 3. 窗口化界面（Windows 风格）

```
╭ ATOM NEO · Configure ─────────────────────────────── vX.Y.Z ╮
│ workspace: /path/to/sandbox                                 │
│ Gateway: offline      Core: offline                         │
│                                                             │
│ ▸ Providers (1)         │  PROVIDERS                        │
│   Model Profiles        │                                   │
│   Decisions             │  No providers configured yet.     │
│   Theme (edex)          │                                   │
│   Gateway (port 3000)   │                                   │
│   Save                  │                                   │
│   ‹ Back                │                                   │
│                                                             │
│ ↑/↓ move · Enter open · W workspace · Esc back              │
╰─────────────────────────────────────────────────────────────╯
```

- **左栏**：Configure 直接列出 wizard 设置项，无 Advanced 层级；Workspace 通过 `W` 修改，不占菜单项。
- **右栏**：随选中项实时显示 provider/模型、profiles、decisions、theme、Gateway 或 Save 目标。
- 同一 `MenuScreen` 在 `>=80` 列分栏，`64–79` 列内联 detail，`<64` 列精简为单列。

**键位约定**：

| 键 | 行为 |
|----|------|
| ↑/↓ | 列表导航 |
| Enter | 选中 / 打开 / 确认 / 提交表单 |
| Tab / ←/→ | 操作栏按钮间移动（带操作栏的 Modal） |
| `d` | ModelsModal 列表内删除高亮模型 |
| Esc | 逐层关闭：子弹窗 → 表单回退 → 当前 Modal → 主菜单层弹「退出不保存?」确认 |
| Ctrl+C / Ctrl+D / EOF | 中止（first-run 退出码 1；config 退出码 0） |

**表单 Modal**：`interactive={false}` 关闭 Modal 全局按键，由内部 `FieldInput`（textarea）接管 Enter/Esc，避免按键双触发。

---

## 4. 步骤流程（first-run 模式）

线性 Modal 链：

```text
ProvidersModal（deepseek / openai / custom）
  → ApiKeyModal（API Key；custom 附加 Env Var 与 Base URL）
    → ModelsModal（模型列表 + baseUrl + thinking + contextLimit）
      → ProfilesModal（三档对话模型映射）
        → DecisionsModal（可直接继续，也可进入 Providers 添加 Jev）
          → ThemeModal
            → ProjectModal（可选，写入 AGENTS.md）
              → ConfirmModal → commit → 退出
```

Esc 逐层回退；根层 Esc 弹退出确认。

---

## 5. 步骤流程（config 模式）

统一 Configure 分栏（`ConfigureView` + embedded `WizardApp`），选择节次进入编辑，完成后返回同一 Configure：

```text
ConfigureView
  ├─ W                 → WorkspacePicker；路径变化先确认，Confirm 丢弃未保存状态并重挂载 WizardApp，Cancel 保留
  ├─ Providers (N)     → ProvidersView（左列表 + 右详情）→ ApiKeyModal → ModelsModal → 返回
  ├─ Model Profiles    → ProfilesModal（只列出 LLM；预填）
  ├─ Decisions         → DecisionsModal（fast、Prediction、Post-Conversation、Continuation）
  ├─ Theme             → ThemeView（左列表 + 真实色块预览；移动仅 Preview，Enter 应用并停留 Theme，Esc 回 Configure）
  ├─ Gateway (clients · port) → GatewayModal（实例列表/安装/加载/编辑/register/start/诊断）
  ├─ Save              → ConfirmModal (SAVE) → commit → Configure + Saved
  └─ Back              → 无修改回 Home；有修改显示 DISCARD UNSAVED CHANGES?
Esc（Configure）→ 退出确认
```

ProjectModal 在 config 模式跳过（不重写 AGENTS.md）。

### Gateway 管理视图

`atom config gateway [--sandbox <path>]` 有 config 时直接打开本视图；没有 config 时进入 Configure 并显示 `No config.json in <workspace>. Configure it first.`。`atom menu` 的 Home → Gateway 与 Configure → Gateway 都直接复用同一 GatewayModal，不再经过 WorkspaceGate；只有顶级 Gateway / `atom config gateway` 的 clients+actions 响应 `W`，Configure 内嵌的 Gateway 属于表单视图，不响应。`atom config` 不带 `gateway` 时打开统一 Configure 设置页。

`GatewayModal` 在保留端口编辑的同时提供实例管理；Gateway 离线时显示 `OFFLINE`，仍可执行 install/load/pack。

- 列表状态来自 Gateway `GET /admin/clients` 与 sandbox `listInstances`：source（package 版本或 directory）、supervisor state、端口、平台、最近 warn/error；仅存在于 config 的实例显示 `configured / unregistered`。UI 不自行推断进程状态。
- 操作：start/stop/reload/register、check（Client `/diagnostics`）、diagnostics/logs、编辑配置；reload/register 失败直接显示服务端 detail。config-only 实例可先编辑 secret，再 register/start。
- 编辑表单由 `manifest.config` 驱动；secret 行始终显示固定 `••••••`，编辑 secret 使用 `SecretFieldInput`（原始输入不渲染），空白表示保持已配置值。
- 安装/加载/打包复用 `atom gateway` CLI handler；`load` 可填写实例 ID，留空使用 manifest.id。
- 保存实例复用 `upsertInstance`；成功后提示 restart/reload 生效，不伪造在线状态。

### 预填规则

| 字段 | 来源 |
|------|------|
| provider 列表 | `config.providers` 的 keys（为空时展示 deepseek/openai/custom） |
| type / models / baseUrl / thinking / contextLimit | `config.providers[x]` 对应字段，缺省类型为 `llm` |
| apiKey | `.env` 中 `providers[x].apiKeyEnv` 对应行 |
| profiles | `config.providerProfiles` |
| decision modes | `config.decisionMode`，缺省为 `legacy / legacy / jev` |
| theme | `config.tui.theme` |
| gatewayPort | `config.gateway.port` |

读取全部为宽松解析（JSON.parse 容忍缺字段），未知字段原样保留。

### Jev 设置

在 Providers 选择 **Add OpenRouter Jev** 可预填 provider ID、`OPENROUTER_API_KEY`、`typesafe/jev-1.13` 和完整 Decisions 端点。其他兼容服务可通过 **Add Provider** 新建，在模型编辑中选择 `jev` 并填写完整的 HTTP(S) 端点。凭据沿用 API Key 表单，保存在沙箱 `.env`。

在 **Decisions** 中，Fast 可选择 Jev、LLM 或 **Use Basic**（清除 `providerProfiles.fast`）。Prediction 和 Post-Conversation 各选 `legacy` 或 `jev`，Continuation 可选 `jev` 或 `rules`。使用 `jev` 模式且没有可用的 Jev 配置时，沿用运行时的 LLM 模拟。离开页面前用 Save 或 Continue 确认，最后在 first-run 的 Save & Exit 或 Configure 的 Save 写盘。

---

## 6. 写盘规则

| 对象 | first-run | config |
|------|-----------|--------|
| config.json | 合并，按 provider 合并写入 | 按 provider 合并（保留其他 provider 与未编辑字段）+ 更新 `gateway.port`（clients 保留） |
| .env | 新增/替换 `apiKeyEnv` 行 | 同左；删除 provider 时保留旧 key 不误删 |
| AGENTS.md | 有项目描述则写入 | 不写入 |
| .atom/installed | 写入 | 不写入 |
| .atom/runtime-config.json | 不触碰 | 不触碰（运行时 overlay 保持独立） |

---

## 7. 编辑原子性与取消回滚

Provider 编辑采用 **pending 快照** 机制（`wizard-logic.ts`）：

```text
Providers 选择/新增 provider
  └─ beginEdit / beginNewProvider → 创建 pending 快照（不写入 editedProviders）
       ├─ ApiKeyModal 提交 → 更新 pending（含 apiKeyEnv/apiKey）
       ├─ ModelsModal 提交 → finalizeEdit 校验通过后落入 editedProviders
       │     └─ 校验失败（models 为空）→ 拒绝 finalize，保持 pending
       └─ 中途 Esc 取消 → 丢弃 pending（原子回滚），editedProviders 与 .env 均不变
```

**提交层双保险**（`commit`）：`models` 为空的 edit 直接跳过；`apiKeyEnv` 为空时写入 `""` 而非 `undefined`（避免 JSON 序列化丢字段）。

**加载层恢复**（`bootstrap/config.ts`）：config.json 中历史遗留的无效 provider 条目会被丢弃、其余配置保留，而非整体回退默认值。

---

## 8. 状态管理

`wizard-logic.ts`（单一文件）承载全部纯逻辑：

```typescript
// 核心类型
export type WizardMode = "first-run" | "config";
export interface WizardState { step; mode; provider; apiKeyEnv; apiKey; models;
  customBaseUrl?; thinking; contextLimit?; profiles; theme; gatewayPort;
  projectDescription; editedProviders; envKeys; }
export type PendingEdit = { id: string; isNew: boolean; edit: ProviderEdit };

// pending 状态机
beginEdit(state, id) / beginNewProvider(state, id) / updatePendingApiKey(...) / finalizeEdit(...)

// 文件 IO
buildInitialState(mode, sandbox)  // 预填
commit(sandbox, state)            // 合并写盘 + .env upsert
readEnvKeys / writeEnvKeys / readJsonFile

// 解析器
addModel / removeModelAt / parseContextLimit / parsePort / collectModelIds
```

---

## 9. 错误处理

| 场景 | 行为 |
|------|------|
| API Key 为空 | 红色提示，停留原表单 |
| Models 为空时 finalize | 拒绝并提示「至少一个模型」 |
| 端口/contextLimit 非法 | 红色提示，不提交 |
| 向导中途 `Ctrl+C` / `Ctrl+D` / EOF | first-run：子进程 exit(1)；config：exit(0) 不保存 |
| config.json 已存在 | 合并写入（不覆盖手动修改的字段） |
| `.env` 已有其他变量 | 仅追加/更新目标 API Key 变量 |

---

## 10. workspace 集成

```jsonc
// src/packages/config-tui/package.json
{
  "name": "@atom-neo/config-tui",
  "version": "1.0.0",
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "scripts": { "typecheck": "tsc --noEmit", "build": "tsc" },
  "dependencies": {
    "@opentui/core": "0.8.4",
    "@opentui/react": "0.8.4",
    "react": "^19.2.8"
  }
}
```

根 `package.json` workspace：`"src/packages/config-tui"`（取代已删除的 setup-wizard 包，Ink 依赖整体移除）。

## 相关文档

| 文档 | 说明 |
|------|------|
| [bootstrap.md](../overview/bootstrap.md) | 启动序列中 first-run 检测与 `config` 早退分支的位置 |
| [sandbox.md](./sandbox.md) | `.atom/installed` 标记文件和沙箱目录结构 |
| [configuration.md](./configuration.md) | 向导输出的 config.json 结构与双层配置 |
