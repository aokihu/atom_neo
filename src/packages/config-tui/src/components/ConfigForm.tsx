import { useEffect, useRef, useState } from "react";
import type { KeyEvent, ScrollBoxRenderable } from "@opentui/core";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { stringWidth } from "@atom-neo/shared";
import { ModalActionBar, useTheme } from "@atom-neo/tui-kit";
import type { ModalAction } from "@atom-neo/tui-kit";
import { truncateByWidth, usePaneHint } from "../menu/menu-frame";
import { MenuSelect } from "../menu/menu-select";
import type { EditorPane } from "../menu/menu-editor-list";
import { fieldLabelWidth, ProviderFieldRow } from "./ProviderFieldRow";

export const CANCEL_ACTION: ModalAction = { key: "cancel", label: "Cancel", role: "cancel" };
export const APPLY_ACTION: ModalAction = { key: "apply", label: "Apply", variant: "primary" };

type Choice = { value: string; label?: string };
type FieldViewport = { width: number; height: number; scrollTop: number };

function readViewport(scroll: ScrollBoxRenderable): FieldViewport {
  return { width: scroll.viewport.width, height: scroll.viewport.height, scrollTop: scroll.scrollTop };
}

export type ConfigField = {
  label: string;
  value: string;
  display?: string;
  configured?: boolean;
  navigate?: boolean;
} & ({ choices: readonly Choice[]; onChoose: (value: string) => void } | { onEdit: () => void });

export function usePaneActions(actions: ModalAction[], onAction: (action: ModalAction) => void) {
  const [actionIndex, setActionIndex] = useState(-1);
  const actionKey = (event: KeyEvent) => {
    if (event.name === "tab") {
      const primary = actions.findIndex(action => !action.disabled && action.variant === "primary");
      setActionIndex(actionIndex < 0 ? Math.max(0, primary) : -1);
      return true;
    }
    if (actionIndex < 0) return false;
    if (event.name === "left" || event.name === "right") {
      const delta = event.name === "left" ? -1 : 1;
      setActionIndex((actionIndex + delta + actions.length) % actions.length);
    } else if (event.name === "return" || event.name === "enter") {
      const action = actions[actionIndex];
      if (action && !action.disabled) onAction(action);
    }
    return true;
  };
  return { actionIndex, actionKey };
}

export function ConfigForm({ title, fields, note, actions, onAction, onBack, focused, width, selected, onSelectionChange,
  labelColumns, error }: EditorPane & {
  title: string;
  fields: ConfigField[];
  note?: string;
  error?: string;
  actions: ModalAction[];
  onAction: (action: ModalAction) => void;
  onBack: () => void;
  selected: number;
  onSelectionChange: (index: number) => void;
  labelColumns?: number;
}) {
  const { colors } = useTheme();
  const { height } = useTerminalDimensions();
  const [expanded, setExpanded] = useState<{ field: number; index: number }>();
  const [viewport, setViewport] = useState<FieldViewport>();
  const { actionIndex, actionKey } = usePaneActions(actions, onAction);
  const scroll = useRef<ScrollBoxRenderable>(null);
  const active = Math.min(selected, fields.length - 1);
  const offset = fieldLabelWidth(width, labelColumns) + 1;
  const expandedField = expanded?.field;
  usePaneHint(focused ? expanded ? "↑↓ · Enter select · Esc close"
    : actionIndex >= 0 ? "←/→ actions · Enter run · Tab fields · Esc back"
    : "↑/↓ fields · Enter open/edit · Tab actions · Esc back" : undefined);

  useEffect(() => {
    if (focused) scroll.current?.scrollChildIntoView(`config-field-${active}`);
  }, [focused, active, width, height]);

  useEffect(() => {
    const fieldScroll = scroll.current;
    if (!focused || expandedField === undefined || !fieldScroll) return;
    const syncViewport = () => {
      const next = readViewport(fieldScroll);
      const row = expandedField - next.scrollTop;
      if (row < 0 || row >= next.height) setExpanded(undefined);
      else setViewport(next);
    };
    fieldScroll.viewport.on("resize", syncViewport);
    fieldScroll.verticalScrollBar.on("change", syncViewport);
    syncViewport();
    return () => {
      fieldScroll.viewport.off("resize", syncViewport);
      fieldScroll.verticalScrollBar.off("change", syncViewport);
    };
  }, [focused, expandedField]);

  const open = (index: number) => {
    const field = fields[index];
    if (!field) return;
    onSelectionChange(index);
    if ("choices" in field) {
      if (!field.choices.length || !scroll.current) return;
      setViewport(readViewport(scroll.current));
      setExpanded({ field: index, index: Math.max(0, field.choices.findIndex(choice => choice.value === field.value)) });
    } else field.onEdit();
  };

  useKeyboard(event => {
    if (!focused || event.ctrl || event.meta) return;
    if (expanded) {
      if (event.name === "escape" || event.name === "left") setExpanded(undefined);
      return;
    }
    if (event.name === "escape" || (event.name === "left" && actionIndex < 0)) onBack();
    else if (!actionKey(event)) {
      if (event.name === "up" || event.name === "down") {
        const delta = (event.name === "up" ? -1 : 1) * (event.shift ? 5 : 1);
        if (fields.length) onSelectionChange((active + delta % fields.length + fields.length) % fields.length);
      } else if (event.name === "return" || event.name === "enter") open(active);
    }
  });

  const openField = expandedField === undefined ? undefined : fields[expandedField];
  let popup;
  if (focused && expanded && viewport && openField && "choices" in openField) {
    // Fields are one cell tall. The viewport begins just below the form title.
    const anchorRow = expanded.field - viewport.scrollTop + 1;
    const below = viewport.height - anchorRow;
    const desired = Math.min(5, openField.choices.length);
    const opensBelow = below >= desired || below >= anchorRow;
    const rows = Math.min(desired, opensBelow ? below : anchorRow);
    const columns = viewport.width - offset;
    if (anchorRow > 0 && anchorRow <= viewport.height && rows > 0 && columns > 0) {
      popup = (
        <box position="absolute" top={opensBelow ? anchorRow + 1 : anchorRow - rows} left={offset}
          width={columns} height={rows} zIndex={1} backgroundColor={colors.bg.popup}>
          <MenuSelect options={openField.choices.map(choice => {
            const labelWidth = Math.max(1, columns - 5);
            const name = truncateByWidth(choice.label ?? choice.value, labelWidth);
            return { key: choice.value, label: choice.value === openField.value
              ? `${name}${" ".repeat(labelWidth - stringWidth(name))} ✓` : name };
          })} height={rows} selected={expanded.index} focused showDescription={false}
            onSelectionChange={index => setExpanded({ field: expanded.field, index })}
            onActivate={(_index, choice) => {
              openField.onChoose(choice.key);
              setExpanded(undefined);
            }} />
        </box>
      );
    }
  }

  return (
    <>
      <box position="relative" flexDirection="column" flexGrow={1} minHeight={2}>
        <text fg={colors.text.bright} wrapMode="none" truncate flexShrink={0}>{title}</text>
        <scrollbox ref={scroll} flexGrow={1} minHeight={1} scrollY>
          {fields.map((field, index) => (
            <ProviderFieldRow key={`${index}:${field.label}`} id={`config-field-${index}`}
              label={field.label} configured={field.configured}
              labelColumns={labelColumns} width={width} value={field.display ?? field.value}
              active={focused && active === index && actionIndex < 0}
              suffix={"choices" in field ? expandedField === index ? "▴" : "▾" : field.navigate ? "›" : undefined}
              onPress={focused && !expanded ? () => open(index) : undefined} />
          ))}
          {note ? <text fg={colors.text.muted}>{note}</text> : null}
        </scrollbox>
        {popup}
      </box>
      {focused && error ? <text fg={colors.status.error} flexShrink={0} wrapMode="none" truncate>{error}</text> : null}
      {focused ? <ModalActionBar pane compact={height < 23} actions={actions}
        selectedIndex={actionIndex} onActivate={expanded ? undefined : onAction} /> : null}
    </>
  );
}
