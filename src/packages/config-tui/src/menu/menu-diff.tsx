import { useEffect, useState } from "react";
import { useKeyboard } from "@opentui/react";
import { Spinner, useTerminalIntegration, useTheme } from "@atom-neo/tui-kit";
import type { ModalAction } from "../modal";
import { MENU_READER_HEIGHT, MenuPage } from "./menu-frame";
import { MenuScroll } from "./menu-scroll";

/** Modal that reviews a unified diff before committing a write. */
export function MenuDiffConfirm({ title, workspace, diff, confirmLabel, heading, message = "Review changes before writing.", error, busy = false, busyLabel, onConfirm, onCancel }: {
  title: string;
  workspace?: string;
  diff: string;
  confirmLabel: string;
  heading?: string;
  message?: string;
  error?: string;
  busy?: boolean;
  busyLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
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
    <MenuPage
      title={title}
      workspace={workspace}
      height={MENU_READER_HEIGHT}
      zIndex={1100}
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
        {heading ? <text fg={colors.text.bright} flexShrink={0}>{heading}</text> : null}
        <text fg={colors.text.muted} flexShrink={0}>{message}</text>
        {error ? <text fg={colors.status.error} flexShrink={0}>{error}</text> : null}
        {copyNotice ? <text fg={colors.text.secondary} flexShrink={0}>{copyNotice}</text> : null}
        {busy ? <box marginTop={1} flexShrink={0}><Spinner label={busyLabel ?? "Working…"} /></box> : null}
        {diff ? (
          <MenuScroll flexGrow={1} focusable focused>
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
    </MenuPage>
  );
}
