# API Key 环境变量引用计划

1. `apiKeyEnv` 首字符是 `$` 时，使用其后的名称查找环境变量。其余字符串按原值作为 API Key，空字符串表示未配置密钥。
2. 配置向导以 `$VAR` 保存环境变量引用，以 `VAR=value` 写入 `.env`。对于已有的内联密钥，向导通过密钥字段读取和保存原值。
3. 配置 API 和 Configure / Backup Import 预览对内联密钥脱敏。导入和运行时配置的写入使用与向导一致的文件权限。
4. 将本地 `sandbox/config.json` 中 DeepSeek 和 OpenRouter Jev 的现有变量名改为 `$VAR` 引用。两个变量均已在本地 `.env` 声明。
5. 验证引用查找、内联原值、空字符串、未定义变量、向导写回和脱敏。
