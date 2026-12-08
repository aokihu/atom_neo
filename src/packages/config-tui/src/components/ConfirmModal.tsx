import { Modal } from "../modal";
import type { ModalAction } from "../modal";
import { useTheme } from "@atom-neo/tui-kit";
import { useMenuChrome } from "../menu/menu-frame";
import type { WizardState } from "../wizard-logic";
import { describeDecisions } from "./DecisionsModal";

function maskKey(key: string): string {
  if (!key) return "(not set)";
  if (key.length <= 6) return "*".repeat(key.length);
  return `${key.slice(0, 6)}***`;
}

export function ConfirmModal({ state, onSave, onBack, error }: {
  state: WizardState;
  onSave: () => void;
  onBack: () => void;
  error?: string;
}) {
  const { colors } = useTheme();
  const { version } = useMenuChrome();
  const entries = Object.entries(state.editedProviders);
  const configMode = state.mode === "config";
  const actions: ModalAction[] = [
    { key: "back", label: "Back", role: "cancel" },
    { key: "save", label: configMode ? "Save" : "Save & Exit", role: "confirm", variant: "primary" },
  ];

  return (
    <Modal
      open
      title={configMode ? "ATOM NEO · SAVE" : "ATOM NEO · SAVE & EXIT"}
      headerRight={version ? <text fg={colors.text.muted}>v{version}</text> : undefined}
      titleTruncate
      width={64}
      actions={actions}
      defaultActionKey="save"
      onClose={onBack}
      onAction={(key) => {
        if (key === "save") onSave();
        else onBack();
      }}
      hint="Enter save · Esc back"
    >
      <box flexDirection="column">
        {error ? <text fg={colors.status.error}>{error}</text> : null}
        <text fg={colors.text.secondary}>Configuration summary:</text>
        {entries.length === 0 && <text fg={colors.text.muted}>  (no provider changes)</text>}
        {entries.map(([id, edit]) => (
          <box key={id} flexDirection="column">
            <box flexDirection="row">
              <text fg={colors.accent.brand} width={20}>{id}</text>
              <text fg={colors.text.primary}>{edit.models.join(", ")}</text>
            </box>
            <box flexDirection="row">
              <text fg={colors.text.muted} width={20}>  apiKey</text>
              <text fg={colors.text.muted}>{maskKey(edit.apiKey)} ({edit.apiKeyEnv || "no env"})</text>
            </box>
          </box>
        ))}
        <box marginTop={1} flexDirection="row">
          <text fg={colors.text.secondary} width={20}>Profiles</text>
          <text fg={colors.text.primary}>{state.profiles.advanced} / {state.profiles.balanced} / {state.profiles.basic}</text>
        </box>
        {describeDecisions(state).map(line => <text key={line} fg={colors.text.secondary}>{line}</text>)}
        <box flexDirection="row">
          <text fg={colors.text.secondary} width={20}>Theme</text>
          <text fg={colors.text.primary}>{state.theme}</text>
        </box>
        {state.mode === "config" && (
          <box flexDirection="row">
            <text fg={colors.text.secondary} width={20}>Gateway port</text>
            <text fg={colors.text.primary}>{state.gatewayPort}</text>
          </box>
        )}
      </box>
    </Modal>
  );
}
