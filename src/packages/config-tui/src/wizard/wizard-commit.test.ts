import { expect, test } from "bun:test";
import { initialState } from "./wizard-state";
import type { WizardState } from "./wizard-state";
import { hasUnsavedChanges } from "./wizard-commit";

function state(overrides: Partial<WizardState> = {}): WizardState {
  return { ...initialState("config"), ...overrides };
}

test("initial state equals its baseline", () => {
  const baseline = state();
  expect(hasUnsavedChanges(baseline, baseline)).toBe(false);
});

test("saved fields trigger unsaved changes", () => {
  const baseline = state();
  const patches: Partial<WizardState>[] = [
    { theme: "nord" },
    { gatewayPort: 4321 },
    { profiles: { ...baseline.profiles, advanced: "openai/gpt" } },
    { decisionMode: { prediction: "jev" } },
    { editedProviders: { deepseek: { apiKeyEnv: "DEEPSEEK_API_KEY", apiKey: "", models: ["m"], thinking: "disabled" } } },
    { envKeys: { DEEPSEEK_API_KEY: "secret" } },
  ];
  for (const patch of patches) {
    expect(hasUnsavedChanges({ ...baseline, ...patch }, baseline)).toBe(true);
  }
});

test("flat edit projections do not count until finalized", () => {
  const baseline = state();
  const edited: WizardState = {
    ...baseline,
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    apiKey: "sk-secret",
    models: ["gpt"],
    customBaseUrl: "https://example.test",
    thinking: "enabled",
    contextLimit: 128000,
  };
  expect(hasUnsavedChanges(edited, baseline)).toBe(false);
});

test("object key order does not create false positives", () => {
  const baseline = state({ envKeys: { A: "1", B: "2" } });
  const reordered = state({ envKeys: { B: "2", A: "1" } });
  expect(hasUnsavedChanges(reordered, baseline)).toBe(false);
});

test("changing an existing env key value counts as unsaved", () => {
  const baseline = state({ envKeys: { A: "1" } });
  const changed = state({ envKeys: { A: "2" } });
  expect(hasUnsavedChanges(changed, baseline)).toBe(true);
});
