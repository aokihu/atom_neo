import { mkdirSync, existsSync, readFileSync } from "node:fs";
import { upsertEnv, writeFileAtomic } from "@atom-neo/shared";
import { readJsonFile } from "./wizard-prefill";
import type { ProviderEdit, WizardState } from "./wizard-state";

const SAVED_FIELDS = [
  "theme",
  "gatewayPort",
  "profiles",
  "decisionMode",
  "editedProviders",
  "envKeys",
] as const;

function stableValue(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableValue).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as Record<string, unknown>)
      .sort()
      .map(key => `${JSON.stringify(key)}:${stableValue((value as Record<string, unknown>)[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Compare only fields that are written to disk; transient edit projections are ignored. */
export function hasUnsavedChanges(current: WizardState, baseline: WizardState): boolean {
  return SAVED_FIELDS.some(field => stableValue(current[field]) !== stableValue(baseline[field]));
}

/** Upsert the given keys into .env — existing lines are replaced, other lines (incl. old keys) are preserved. */
export function writeEnvKeys(envPath: string, keys: Record<string, string>): void {
  const existing = existsSync(envPath) ? readFileSync(envPath, "utf-8") : "";
  writeFileAtomic(envPath, upsertEnv(existing, keys));
}

function buildProviderEntry(prev: Record<string, any> | undefined, edit: ProviderEdit): Record<string, any> {
  return {
    ...(prev ?? {}),
    ...(edit.type ? { type: edit.type } : {}),
    ...(edit.protocol ? { protocol: edit.protocol } : {}),
    apiKeyEnv: edit.apiKeyEnv ? `$${edit.apiKeyEnv}` : edit.apiKey,
    models: edit.models,
    ...(edit.baseUrl ? { baseUrl: edit.baseUrl } : {}),
    thinking: edit.thinking,
    ...(edit.contextLimit ? { contextLimit: edit.contextLimit } : {}),
  };
}

/**
 * Pure merge used by both commit and the Save diff preview.
 * Unknown fields are preserved and provider edits without models are skipped.
 */
export function buildConfigUpdate(existing: Record<string, any>, state: WizardState, removedProviders: readonly string[] = []): Record<string, any> {
  const prevProviders = (existing.providers ?? {}) as Record<string, Record<string, any>>;

  const merged: Record<string, any> = { ...existing };
  merged.providerProfiles = { ...(existing.providerProfiles ?? {}), ...state.profiles };
  if (state.profiles.fast === undefined && Object.hasOwn(state.profiles, "fast")) delete merged.providerProfiles.fast;
  if (Object.keys(state.decisionMode).length > 0) {
    merged.decisionMode = { ...(existing.decisionMode ?? {}), ...state.decisionMode };
  }
  merged.providers = { ...prevProviders };
  for (const id of removedProviders) delete merged.providers[id];
  for (const [id, edit] of Object.entries(state.editedProviders)) {
    if (edit.models.length === 0) continue;
    merged.providers[id] = buildProviderEntry(prevProviders[id], edit);
  }
  merged.tui = { ...(existing.tui ?? {}), theme: state.theme };
  if (state.mode === "config") {
    merged.gateway = { ...(existing.gateway ?? {}), port: state.gatewayPort ?? 3000 };
  }
  return merged;
}

/**
 * Write config.json (per-provider merge, unknown fields preserved) + .env (upsert only).
 * Invalid provider edits (no models) are skipped so a cancelled edit can never corrupt the config.
 * first-run additionally writes AGENTS.md (when described) and the .atom/installed marker.
 */
export function commit(sandboxPath: string, state: WizardState, snapshot?: Record<string, any>, removedProviders?: readonly string[]): void {
  mkdirSync(sandboxPath, { recursive: true });

  const existing = snapshot ?? readJsonFile(`${sandboxPath}/config.json`) ?? {};
  const merged = buildConfigUpdate(existing, state, removedProviders);

  writeFileAtomic(`${sandboxPath}/config.json`, JSON.stringify(merged, null, 2) + "\n", { mode: 0o600 });

  if (Object.keys(state.envKeys).length > 0) {
    writeEnvKeys(`${sandboxPath}/.env`, state.envKeys);
  }

  if (state.mode === "first-run") {
    if (state.projectDescription) {
      const template = [
        "# 项目开发指引",
        "",
        "## 代码规范",
        "- 遵循 \"Less code, more power\" 原则，代码精简干练",
        "- 避免重复创建相似功能，复用已有代码",
        "- 先思考后编写，禁止盲目编写",
        "",
        "## 项目信息",
        state.projectDescription,
        "",
      ].join("\n");
      writeFileAtomic(`${sandboxPath}/AGENTS.md`, template);
    }
    mkdirSync(`${sandboxPath}/.atom`, { recursive: true });
    writeFileAtomic(`${sandboxPath}/.atom/installed`, "");
  }
}
