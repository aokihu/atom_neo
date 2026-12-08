import { PROVIDERS } from "@atom-neo/shared";
import type { ProviderPreset, ProviderType } from "@atom-neo/shared";
import { CONVERSATION_LEVELS, viewOf } from "./wizard-state";
import type { ProviderEdit, WizardState } from "./wizard-state";
import { isDecisionEndpoint } from "./wizard-input";

// ─── Pending-edit state machine (atomic rollback) ─────────────────────────

export type PendingEdit = { id: string; isNew: boolean; edit: ProviderEdit };

export function cloneEdit(edit: ProviderEdit): ProviderEdit {
  return { ...edit, models: [...edit.models] };
}

export function emptyEdit(): ProviderEdit {
  return { apiKeyEnv: "", apiKey: "", models: [], thinking: "disabled" };
}

/** Start editing an existing provider (snapshot copy) or a known first-run provider. */
export function beginEdit(state: WizardState, id: string, preset = PROVIDERS[id]): { state: WizardState; pending: PendingEdit | null } {
  const existing = Object.hasOwn(state.editedProviders, id) ? state.editedProviders[id] : undefined;
  if (existing) {
    const edit = { ...cloneEdit(existing), apiKey: state.envKeys[existing.apiKeyEnv] ?? existing.apiKey };
    const pending: PendingEdit = { id, isNew: false, edit };
    return { state: { ...state, ...viewOf(id, edit) }, pending };
  }
  if (!preset) return { state, pending: null };
  return beginNewProvider(state, id, preset);
}

/** Start editing a brand-new provider, optionally seeded from a connection preset. */
export function beginNewProvider(state: WizardState, id: string, preset?: ProviderPreset): { state: WizardState; pending: PendingEdit } {
  const edit: ProviderEdit = {
    ...emptyEdit(),
    ...preset,
    apiKey: preset ? state.envKeys[preset.apiKeyEnv] ?? "" : "",
    models: preset ? [...preset.models] : [],
  };
  return {
    state: { ...state, ...viewOf(id, edit) },
    pending: { id, isNew: true, edit },
  };
}

/** Apply the API-key step to the pending edit (still not finalized). */
export function updatePendingApiKey(
  state: WizardState,
  pending: PendingEdit,
  apiKey: string,
  baseUrl?: string,
  env?: string,
): { state: WizardState; pending: PendingEdit } {
  const apiKeyEnv = env ?? pending.edit.apiKeyEnv;
  const edit: ProviderEdit = { ...pending.edit, apiKeyEnv, apiKey, baseUrl: baseUrl ?? pending.edit.baseUrl };
  return {
    state: { ...state, apiKey, apiKeyEnv, customBaseUrl: edit.baseUrl },
    pending: { ...pending, edit },
  };
}

/**
 * Finalize the pending edit into editedProviders. Returns null when invalid
 * (e.g. no models) — the caller keeps the pending edit untouched, so a later
 * cancel still rolls back cleanly.
 */
export function finalizeEdit(
  state: WizardState,
  pending: PendingEdit,
  patch: Pick<ProviderEdit, "type" | "models" | "baseUrl" | "thinking" | "contextLimit">,
): WizardState | null {
  if (patch.models.length === 0) return null;
  const edit: ProviderEdit = { ...pending.edit, ...patch };
  if (edit.type === "jev" && !isDecisionEndpoint(edit.baseUrl)) return null;
  const editedProviders = { ...state.editedProviders, [pending.id]: edit };
  const profiles = { ...state.profiles };
  const prefix = `${pending.id}/`;
  const firstLlm = collectModelIds(editedProviders, "llm")[0];
  const firstLlmProvider = edit.type !== "jev" && !collectModelIds(state.editedProviders, "llm").length;
  for (const level of CONVERSATION_LEVELS) {
    const selected = profiles[level];
    const needsModel = firstLlmProvider || (selected.startsWith(prefix)
      && (edit.type === "jev" || !edit.models.includes(selected.slice(prefix.length))));
    if (!needsModel) continue;
    if (!firstLlm) return null;
    profiles[level] = edit.type === "jev" ? firstLlm : prefix + edit.models[0];
  }
  if (profiles.fast?.startsWith(prefix) && !edit.models.includes(profiles.fast.slice(prefix.length))) {
    profiles.fast = undefined;
  }
  const envKeys = { ...state.envKeys, ...(edit.apiKeyEnv ? { [edit.apiKeyEnv]: edit.apiKey } : {}) };
  return {
    ...state,
    models: edit.models,
    customBaseUrl: edit.baseUrl,
    thinking: edit.thinking,
    contextLimit: edit.contextLimit,
    editedProviders,
    profiles,
    envKeys,
  };
}

export function providerRemovalIssues(state: WizardState, id: string): string[] {
  const provider = Object.hasOwn(state.editedProviders, id) ? state.editedProviders[id] : undefined;
  if (!provider) return ["Provider no longer exists."];
  const levels = [...CONVERSATION_LEVELS, "fast"] as const;
  const references = levels.filter(level => {
    const model = state.profiles[level];
    return typeof model === "string" && model.startsWith(`${id}/`);
  });
  const issues: string[] = [];
  if (references.length) issues.push(`Used by: ${references.join(", ")}. Reassign these models first.`);
  const remaining = Object.entries(state.editedProviders).some(([otherId, edit]) => (
    otherId !== id && edit.type !== "jev" && edit.models.length > 0
  ));
  if (provider.type !== "jev" && !remaining) issues.push("Keep at least one LLM with a configured model.");
  return issues;
}

/** All "provider/model" ids from finalized edits, for the profiles step. */
export function collectModelIds(editedProviders: Record<string, ProviderEdit>, type?: ProviderType): string[] {
  const ids = new Set<string>();
  for (const [id, edit] of Object.entries(editedProviders)) {
    if (type && (edit.type ?? "llm") !== type) continue;
    for (const model of edit.models) ids.add(`${id}/${model}`);
  }
  return [...ids].sort();
}
