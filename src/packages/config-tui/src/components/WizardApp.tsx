import { useEffect, useReducer, useState } from "react";
import { ThemeProvider } from "@atom-neo/tui-kit";
import type { ModelEdit } from "./ModelsModal";
import type { GatewayInstanceActions } from "../gateway-status";
import { buildConfigDiff } from "../menu/config-diff";
import { MenuDiffConfirm } from "../menu/menu-diff";
import { buildConfigUpdate, commit, finalizeEdit, hasUnsavedChanges, readEnvKeys, readJsonFile } from "../wizard-logic";
import type { WizardMode, WizardState } from "../wizard-logic";
import { allowDecisionProviders, createWizardUiState, resolveView, wizardReducer } from "../wizard/wizard-reducer";
import type { WizardInitialView } from "../wizard/wizard-reducer";
import { WizardBackground, WizardQuitConfirm } from "../wizard/wizard-overlays";
import { WizardProviderViews, WizardSettingsViews } from "../wizard/WizardViews";
import { ConfigureView } from "../menu/configure-view";

export type WizardChrome = {
  workspace: string;
  gateway: "online" | "offline" | "unknown";
  core: "online" | "offline" | "unknown";
  suspended?: boolean;
  onWorkspaceRequested: () => void;
  onThemeChange?: (theme: string) => void;
  notice?: string;
  error?: string;
};

function prepareSave(sandboxPath: string, wizard: WizardState): { diff: string; existing: Record<string, any> } | undefined {
  const existing = readJsonFile(`${sandboxPath}/config.json`) ?? {};
  const envBeforeKeys = Object.keys(readEnvKeys(`${sandboxPath}/.env`));
  const envAfterKeys = [...new Set([...envBeforeKeys, ...Object.keys(wizard.envKeys)])];
  const diff = buildConfigDiff({
    before: existing,
    after: buildConfigUpdate(existing, wizard),
    envBeforeKeys,
    envAfterKeys,
  });
  return diff ? { diff, existing } : undefined;
}

export function WizardApp({ sandboxPath, mode, initialView, gatewayActions, onComplete, onAbort, chrome }: {
  sandboxPath: string;
  mode: WizardMode;
  initialView?: WizardInitialView;
  gatewayActions?: GatewayInstanceActions;
  onComplete: () => void;
  onAbort: () => void;
  chrome?: WizardChrome;
}) {
  const [ui, dispatch] = useReducer(wizardReducer, undefined, () => createWizardUiState(mode, sandboxPath, initialView));
  const [pendingSave, setPendingSave] = useState<{ diff: string; existing: Record<string, any> }>();
  const [baseline, setBaseline] = useState(ui.wizard);
  const { wizard, pending } = ui;
  const view = resolveView(ui);
  const allowJev = allowDecisionProviders(ui);
  const dirty = hasUnsavedChanges(wizard, baseline);
  const requestConfigureBack = () => {
    if (mode === "config" && !dirty) {
      onAbort();
      return;
    }
    dispatch({ type: "quit-request" });
  };

  const submitModels = (patch: ModelEdit) => {
    if (!pending || finalizeEdit(wizard, pending, patch) === null) return false;
    dispatch({ type: "models-submit", patch });
    return true;
  };

  const finishSave = (snapshot?: Record<string, any>) => {
    commit(sandboxPath, wizard, snapshot);
    setBaseline(wizard);
    dispatch({ type: "confirm-back" });
    onComplete();
  };

  const save = () => {
    if (mode === "config") {
      const pending = prepareSave(sandboxPath, wizard);
      if (pending) {
        setPendingSave(pending);
        return;
      }
    }
    finishSave();
  };

  const embedded = mode === "config" && chrome !== undefined;
  const views = { view, wizard, pending, allowJev, dispatch, chrome };

  useEffect(() => {
    if (embedded) chrome?.onThemeChange?.(wizard.theme);
  }, [embedded, chrome?.onThemeChange, wizard.theme]);

  const content = (
    <>
      {!embedded ? <WizardBackground /> : null}
      {embedded && chrome && (view?.kind === "menu" || view?.kind === "confirm") ? (
        <ConfigureView
          ui={ui}
          dispatch={dispatch}
          workspace={chrome.workspace}
          gateway={chrome.gateway}
          core={chrome.core}
          suspended={chrome.suspended || view?.kind !== "menu" || Boolean(pendingSave)}
          onWorkspaceRequested={chrome.onWorkspaceRequested}
          onBackRequested={requestConfigureBack}
          notice={chrome.notice}
          error={chrome.error}
        />
      ) : null}
      <WizardProviderViews {...views} onModelsSubmit={submitModels} />
      {pendingSave ? (
        <MenuDiffConfirm
          title="SAVE"
          diff={pendingSave.diff}
          confirmLabel="Save"
          onConfirm={() => {
            const snapshot = pendingSave.existing;
            setPendingSave(undefined);
            finishSave(snapshot);
          }}
          onCancel={() => {
            setPendingSave(undefined);
            dispatch({ type: "confirm-back" });
          }}
        />
      ) : (
        <WizardSettingsViews
          {...views}
          sandboxPath={sandboxPath}
          gatewayActions={gatewayActions}
          onSave={save}
          chrome={chrome}
        />
      )}
      <WizardQuitConfirm
        open={ui.quitConfirm}
        mode={mode}
        onQuit={onAbort}
        onCancel={() => dispatch({ type: "quit-cancel" })}
      />
    </>
  );

  return embedded ? content : <ThemeProvider theme={wizard.theme}>{content}</ThemeProvider>;
}
