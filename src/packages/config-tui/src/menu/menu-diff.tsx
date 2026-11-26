import { useEffect, useState } from "react";
import { useKeyboard } from "@opentui/react";
import { Spinner, useTerminalIntegration, useTheme } from "@atom-neo/tui-kit";
import { Modal } from "../modal";
import type { ModalAction } from "../modal";
import { useMenuChrome } from "./menu-frame";
import { MenuScroll } from "./menu-scroll";

/** Modal that reviews a unified diff before committing a write. */
export function MenuDiffConfirm({ title, diff, confirmLabel, message = "Review changes before writing.", busy = false, busyLabel, onConfirm, onCancel }: {
  title: string;
  diff: string;
  confirmLabel: string;
  message?: string;
  busy?: boolean;
  busyLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  const { version, breadcrumb } = useMenuChrome();
  const terminal = useTerminalIntegration();
  const [copyNotice, setCopyNotice] = useState("");
  useEffect(() => {
    terminal.blocked("Reviewing changes");
    return () => { terminal.idle("Ready"); };
  }, [terminal]);
  useKeyboard((event) => {
    if (event.ctrl || event.meta || event.name.toLowerCase() !== "c") return;
    setCopyNotice(terminal.copy(diff) ? "Copied diff" : "Clipboard unavailable");
  });
  const actions: ModalAction[] = [
    { key: "cancel", label: "Cancel", role: "cancel", disabled: busy },
    { key: "confirm", label: confirmLabel, role: "confirm", variant: "primary", disabled: busy },
  ];
  return (
    <Modal
      open
      title={`ATOM NEO · ${title}`}
      breadcrumb={breadcrumb}
      headerRight={version ? <text fg={colors.text.muted}>v{version}</text> : undefined}
      titleTruncate
      width={96}
      height={22}
      actions={actions}
      defaultActionKey="confirm"
      onAction={(key) => {
        if (busy) return;
        if (key === "confirm") onConfirm();
        else onCancel();
      }}
      onClose={busy ? undefined : onCancel}
      hint="C copy · Tab/←/→ · Enter · Esc"
    >
      <box flexDirection="column" flexGrow={1} minHeight={0}>
        <text fg={colors.text.muted} flexShrink={0}>{message}</text>
        {copyNotice ? <text fg={colors.text.secondary} flexShrink={0}>{copyNotice}</text> : null}
        {busy ? <box marginTop={1} flexShrink={0}><Spinner label={busyLabel ?? "Working…"} /></box> : null}
        {diff ? (
          <MenuScroll height={14} focusable focused>
            <diff
              diff={diff}
              view="unified"
              showLineNumbers
              fg={colors.text.primary}
              addedSignColor={colors.status.success}
              removedSignColor={colors.status.error}
            />
          </MenuScroll>
        ) : (
          <text fg={colors.text.muted} flexShrink={0}>No reviewable config/.env changes.</text>
        )}
      </box>
    </Modal>
  );
}
