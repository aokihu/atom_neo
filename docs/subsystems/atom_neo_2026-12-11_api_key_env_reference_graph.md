# API Key 环境变量引用流程

```mermaid
flowchart TD
    Config["config.json · $DEEPSEEK_API_KEY 或内联 API Key"]
    Parse["shared/config/providers.ts · resolveProviderApiKey"]
    Runtime["runtime-service.ts · 使用 process.env 解析引用"]
    Prefill["wizard-prefill.ts · 使用 .env 预填密钥"]
    Commit["wizard-commit.ts · 写入 $VAR 或内联密钥"]
    Env[".env · DEEPSEEK_API_KEY=value"]
    Output["配置 API / Diff · 隐藏内联密钥"]

    Config --> Parse
    Parse --> Runtime
    Parse --> Prefill
    Config --> Output
    Env --> Prefill
    Prefill --> Commit
    Commit --> Config
    Commit --> Env
```
