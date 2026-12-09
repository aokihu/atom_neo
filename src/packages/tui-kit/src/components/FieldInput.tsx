import { useEffect, useRef, useState } from "react";
import type { KeyBinding, KeyEvent, TextareaRenderable } from "@opentui/core";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { ModalActionBar } from "../modal/ModalActionBar";
import type { ModalAction } from "../modal/types";
import { useTheme } from "../theme";

const keyBindings: KeyBinding[] = [
  { name: "enter", action: "submit" },
];

/** Single-line form field rendered inside a modal: Enter submits, Esc cancels. */
export function FieldInput({ label, value, placeholder, error, onSubmit, onCancel, confirmLabel }: {
  label: string;
  value: string;
  placeholder?: string;
  error?: string;
  onSubmit: (text: string) => void;
  onCancel: () => void;
  confirmLabel?: string;
}) {
  const { colors } = useTheme();
  const { height } = useTerminalDimensions();
  const compact = Boolean(confirmLabel) && height < 23;
  const taRef = useRef<TextareaRenderable>(null);
  const [actionIndex, setActionIndex] = useState(-1);

  useEffect(() => {
    if (taRef.current && taRef.current.plainText !== value) taRef.current.setText(value);
  }, [value]);

  const handleKeyDown = (event: KeyEvent) => {
    if (event.name === "escape") onCancel();
  };

  const handleSubmit = () => {
    onSubmit((taRef.current?.plainText ?? "").trim());
  };

  const actions: ModalAction[] = confirmLabel ? [
    { key: "cancel", label: "Cancel", role: "cancel" },
    { key: "confirm", label: confirmLabel, variant: "primary", role: "confirm" },
  ] : [];
  const activate = (action: ModalAction) => action.key === "cancel" ? onCancel() : handleSubmit();
  useKeyboard(event => {
    if (!confirmLabel || event.ctrl || event.meta) return;
    if (event.name === "tab") {
      setActionIndex(actionIndex < 0 ? 1 : -1);
      event.preventDefault();
    } else if (actionIndex >= 0) {
      if (event.name === "escape") onCancel();
      else if (event.name === "left" || event.name === "right") setActionIndex(1 - actionIndex);
      else if (event.name === "enter" || event.name === "return") activate(actions[actionIndex]!);
    }
  });

  return (
    <box flexDirection="column" flexGrow={confirmLabel ? 1 : undefined} minHeight={0}>
      <box marginBottom={confirmLabel ? 0 : 1}>
        <text fg={colors.text.secondary}>{label}</text>
      </box>
      <box
        border={compact ? ["left", "right"] : true}
        borderStyle="single"
        borderColor={colors.border.default}
        paddingX={1}
        backgroundColor={colors.bg.input}
      >
        <textarea
          ref={taRef}
          placeholder={placeholder ?? ""}
          onSubmit={handleSubmit}
          onContentChange={() => {}}
          onKeyDown={handleKeyDown}
          keyBindings={keyBindings}
          focused={actionIndex < 0}
          height={1}
          backgroundColor={colors.bg.input}
          focusedBackgroundColor={colors.bg.input}
          textColor={colors.text.primary}
          placeholderColor={colors.text.muted}
        />
      </box>
      {error ? (
        <box marginTop={confirmLabel ? 0 : 1}>
          <text fg={colors.status.error}>{error}</text>
        </box>
      ) : null}
      {confirmLabel ? <>
        <box flexGrow={1} />
        <ModalActionBar pane compact={compact} actions={actions}
          selectedIndex={actionIndex} onActivate={activate} />
      </> : null}
    </box>
  );
}
