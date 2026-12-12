# API Key 环境变量引用涉及文件

| 文件 | 计划修改 |
|------|----------|
| `sandbox/config.json` | 为 DeepSeek 和 OpenRouter Jev 的环境变量引用添加 `$`。该文件由本地 sandbox 管理。 |
| `src/packages/shared/src/config/providers.ts` 和 shared 导出 | 共享引用解析、密钥读取和显示脱敏逻辑。 |
| `src/services/runtime/runtime-service.ts`、`scripts/continuation-evidence-experiment.ts` | 统一解析 Provider API Key。 |
| `src/packages/config-tui/src/wizard/wizard-prefill.ts`、`src/packages/config-tui/src/wizard/wizard-commit.ts`、`src/packages/config-tui/src/components/ProviderEditor.tsx` | 回填引用或内联密钥。保存时按向导的环境变量字段决定写入 `$VAR` 还是内联密钥。 |
| `src/packages/core/src/api/config.ts`、`src/packages/config-tui/src/menu/config-diff.ts` | 在配置响应和预览中隐藏内联密钥。 |
| `src/bootstrap/config.ts`、`src/bootstrap/backup.ts` | 用 `0600` 写入 Core 生成的配置、运行时配置和导入的配置。 |
| 运行时、向导、配置 API、Diff、启动与 smoke 的既有测试 | 验证两种取值模式、写回和脱敏。将表示环境变量的测试配置加上 `$`。 |
| `docs/subsystems/configuration.md`、`docs/subsystems/first-run-wizard.md`、`docs/subsystems/jev-decisions.md`、`docs/subsystems/backup.md` | 说明取值、写回和脱敏规则，更新配置示例。 |

读取示例

```ts
const parseApiKeyEnv = (value: string): string | undefined =>
  value.startsWith("$") ? value.slice(1) : undefined;

const apiKey = resolveProviderApiKey(providerConfig?.apiKeyEnv ?? "", process.env);
```
