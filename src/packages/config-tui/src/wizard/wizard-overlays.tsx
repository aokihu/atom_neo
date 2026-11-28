import { useTerminalDimensions } from "@opentui/react";
import { useTheme } from "@atom-neo/tui-kit";
import { useMenuChrome } from "../menu/menu-frame";
import { Modal } from "../modal";
import type { ModalAction } from "../modal";
import type { WizardMode } from "../wizard-logic";

export function WizardBackground() {
  const { colors } = useTheme();
  return (
    <box width="100%" height="100%" backgroundColor={colors.bg.page} />
  );
}

export function WizardQuitConfirm({ open, mode = "first-run", onQuit, onCancel }: {
  open: boolean;
  mode?: WizardMode;
  onQuit: () => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  const { width } = useTerminalDimensions();
  const { version } = useMenuChrome();
  const config = mode === "config";
  const shownVersion = config && width < 48 ? undefined : version;
  const actions: ModalAction[] = [
    { key: "cancel", label: "Cancel", role: "cancel" },
    { key: "quit", label: config ? "Discard" : "Quit", role: "destructive", variant: "danger" },
  ];
  return (
    <Modal
      open={open}
      title={config ? "ATOM NEO · DISCARD CHANGES?" : "ATOM NEO · QUIT WITHOUT SAVING?"}
      headerRight={shownVersion ? <text fg={colors.text.muted}>v{shownVersion}</text> : undefined}
      titleTruncate
      width={48}
      zIndex={1200}
      actions={actions}
      defaultActionKey="cancel"
      onClose={onCancel}
      onAction={(key) => { if (key === "quit") onQuit(); else onCancel(); }}
    >
      <text fg={colors.text.secondary}>
        {config
          ? "Leave Configure without saving? All unsaved changes will be discarded."
          : "All unsaved changes will be discarded."}
      </text>
    </Modal>
  );
}
