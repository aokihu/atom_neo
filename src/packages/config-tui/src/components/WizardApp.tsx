import { useEffect, useReducer, useState } from "react";
import { ThemeProvider } from "@atom-neo/tui-kit";
import type { ModelEdit } from "./ModelsModal";
import type { GatewayInstanceActions } from "../gateway-status";
import { buildConfigDiff } from "../menu/config-diff";
import { MenuDiffConfirm } from "../menu/menu-diff";
import { buildConfigUpdate, commit, finalizeEdit, readEnvKeys, readJsonFile } from "../wizard-logic";
import type { WizardMode } from "../wizard-logic";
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
  onWorkspace: () => void;
  onThemeChange?: (theme: string) => void;
  notice?: string;
  error?: string;
};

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
  const [saveDiff, setSaveDiff] = useState<string>();
  const { wizard, pending } = ui;
  const view = resolveView(ui);
  const allowJev = allowDecisionProviders(ui);

  const submitModels = (patch: ModelEdit) => {
    if (!pending || finalizeEdit(wizard, pending, patch) === null) return false;
    dispatch({ type: "models-submit", patch });
    return true;
  };

  const finishSave = () => {
    commit(sandboxPath, wizard);
    dispatch({ type: "confirm-back" });
    onComplete();
  };

  const save = () => {
    if (mode === "config") {
      const existing = readJsonFile(`${sandboxPath}/config.json`) ?? {};
      const envBeforeKeys = Object.keys(readEnvKeys(`${sandboxPath}/.env`));
      const envAfterKeys = [...new Set([...envBeforeKeys, ...Object.keys(wizard.envKeys)])];
      const diff = buildConfigDiff({
        before: existing,
        after: buildConfigUpdate(existing, wizard),
        envBeforeKeys,
        envAfterKeys,
      });
      if (diff) {
        setSaveDiff(diff);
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
      {embedded && view?.kind === "menu" && chrome ? (
        <ConfigureView
          ui={ui}
          dispatch={dispatch}
          workspace={chrome.workspace}
          gateway={chrome.gateway}
          core={chrome.core}
          suspended={chrome.suspended}
          onWorkspace={chrome.onWorkspace}
          notice={chrome.notice}
          error={chrome.error}
        />
      ) : null}
      <WizardProviderViews {...views} onModelsSubmit={submitModels} />
      {saveDiff ? (
        <MenuDiffConfirm
          title="SAVE & EXIT"
          diff={saveDiff}
          confirmLabel="Save"
          onConfirm={() => {
            setSaveDiff(undefined);
            finishSave();
          }}
          onCancel={() => {
            setSaveDiff(undefined);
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
        onQuit={onAbort}
        onCancel={() => dispatch({ type: "quit-cancel" })}
      />
    </>
  );

  return embedded ? content : <ThemeProvider theme={wizard.theme}>{content}</ThemeProvider>;
}
