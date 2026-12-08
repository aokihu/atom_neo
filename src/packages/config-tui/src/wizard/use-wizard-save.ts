import { useState } from "react";
import { buildConfigDiff } from "../menu/config-diff";
import { buildConfigUpdate, commit, hasUnsavedChanges, readEnvKeys, readJsonFile } from "../wizard-logic";
import type { WizardState } from "./wizard-state";

function prepareSave(sandboxPath: string, wizard: WizardState, baseline: WizardState) {
  const existing = readJsonFile(`${sandboxPath}/config.json`, true) ?? {};
  const envBeforeKeys = Object.keys(readEnvKeys(`${sandboxPath}/.env`));
  const envAfterKeys = [...new Set([...envBeforeKeys, ...Object.keys(wizard.envKeys)])];
  const removedProviders = Object.keys(baseline.editedProviders)
    .filter(id => !Object.hasOwn(wizard.editedProviders, id));
  const diff = buildConfigDiff({
    before: existing,
    after: buildConfigUpdate(existing, wizard, removedProviders),
    envBeforeKeys,
    envAfterKeys,
  });
  return { diff, existing, removedProviders };
}

export function useWizardSave(sandboxPath: string, wizard: WizardState, onReviewClosed: () => void, onComplete: () => void) {
  const [baseline, setBaseline] = useState(wizard);
  const [review, setReview] = useState<ReturnType<typeof prepareSave>>();
  const [error, setError] = useState("");

  const finish = (snapshot?: ReturnType<typeof prepareSave>) => {
    try {
      commit(sandboxPath, wizard, snapshot?.existing, snapshot?.removedProviders);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      return;
    }
    setError("");
    setReview(undefined);
    setBaseline(wizard);
    onReviewClosed();
    onComplete();
  };

  return {
    error,
    dirty: hasUnsavedChanges(wizard, baseline),
    diff: review?.diff,
    save: () => {
      setError("");
      try {
        const pending = wizard.mode === "config" ? prepareSave(sandboxPath, wizard, baseline) : undefined;
        if (pending?.diff) setReview(pending);
        else finish(pending);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught));
      }
    },
    confirm: () => { if (review) finish(review); },
    cancel: () => {
      setReview(undefined);
      setError("");
      onReviewClosed();
    },
  };
}
