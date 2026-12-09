import { useEffect, useReducer, useState } from "react";
import { ThemeProvider } from "@atom-neo/tui-kit";
import type { ModelEdit } from "./ModelsModal";
import type { GatewayInstanceActions } from "../gateway-status";
import { MenuDiffConfirm } from "../menu/menu-diff";
import { finalizeEdit } from "../wizard-logic";
import type { WizardMode } from "../wizard-logic";
import { allowDecisionProviders, createWizardUiState, resolveView, wizardReducer } from "../wizard/wizard-reducer";
import type { WizardInitialView } from "../wizard/wizard-reducer";
import { WizardBackground, WizardQuitConfirm } from "../wizard/wizard-overlays";
import { WizardProviderViews, WizardSettingsViews } from "../wizard/WizardViews";
import { useWizardSave } from "../wizard/use-wizard-save";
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
  const [selection, setSelection] = useState(0);
  const { wizard, pending } = ui;
  const view = resolveView(ui);
  const allowJev = allowDecisionProviders(ui);
  const save = useWizardSave(sandboxPath, wizard, () => dispatch({ type: "confirm-back" }), onComplete);
  const requestConfigureBack = () => {
    if (mode === "config" && !save.dirty) {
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

  const embedded = mode === "config" && chrome !== undefined;
  const configureVisible = view && ["menu", "confirm", "profiles", "decisions", "theme"].includes(view.kind);
  const views = { view, wizard, pending, allowJev, dispatch, chrome };

  useEffect(() => {
    if (embedded) chrome?.onThemeChange?.(wizard.theme);
  }, [embedded, chrome?.onThemeChange, wizard.theme]);

  const content = (
    <>
      {!embedded ? <WizardBackground /> : null}
      {embedded && chrome && configureVisible ? (
        <ConfigureView
          ui={ui}
          dispatch={dispatch}
          workspace={chrome.workspace}
          gateway={chrome.gateway}
          core={chrome.core}
          suspended={chrome.suspended || Boolean(save.diff)}
          selection={selection}
          onSelectionChange={setSelection}
          onSave={save.save}
          onWorkspaceRequested={chrome.onWorkspaceRequested}
          onBackRequested={requestConfigureBack}
          notice={chrome.notice}
          error={save.error || chrome.error}
        />
      ) : null}
      <WizardProviderViews {...views} onModelsSubmit={submitModels} />
      {save.diff ? (
        <MenuDiffConfirm
          title="Configure"
          heading="Review changes"
          workspace={sandboxPath}
          error={save.error}
          diff={save.diff}
          confirmLabel="Save"
          onConfirm={save.confirm}
          onCancel={save.cancel}
        />
      ) : (
        <WizardSettingsViews
          {...views}
          sandboxPath={sandboxPath}
          gatewayActions={gatewayActions}
          onSave={save.save}
          error={save.error}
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
