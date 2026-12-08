import { OPENROUTER_JEV, PROVIDERS } from "@atom-neo/shared";
import type { ProviderPreset } from "@atom-neo/shared";

type PresetChoice = { id: string; label: string; preset?: ProviderPreset };

export const PROVIDER_PRESETS: readonly PresetChoice[] = [
  { id: "openai", label: "OpenAI", preset: PROVIDERS.openai },
  { id: "anthropic", label: "Anthropic", preset: { protocol: "anthropic", apiKeyEnv: "ANTHROPIC_API_KEY", models: [] } },
  { id: "deepseek", label: "DeepSeek", preset: PROVIDERS.deepseek },
  { id: "openrouter", label: "OpenRouter", preset: {
    protocol: "openai-compatible", baseUrl: "https://openrouter.ai/api/v1", apiKeyEnv: "OPENROUTER_API_KEY", models: [],
  } },
  { id: "qwen", label: "Qwen", preset: {
    protocol: "openai-compatible", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", apiKeyEnv: "DASHSCOPE_API_KEY", models: [],
  } },
  { id: "ollama", label: "Ollama", preset: {
    protocol: "openai-compatible", baseUrl: "http://localhost:11434/v1", apiKeyEnv: "", models: [],
  } },
  { id: OPENROUTER_JEV, label: "OpenRouter Jev", preset: PROVIDERS[OPENROUTER_JEV] },
  { id: "__custom__", label: "Custom endpoint" },
];
