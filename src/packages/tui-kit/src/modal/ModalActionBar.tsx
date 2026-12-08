import { Fragment } from "react";
import { useTheme } from "../theme";
import type { ModalAction } from "./types";

interface ModalActionBarProps {
  actions: ModalAction[];
  selectedIndex: number;
  focused?: boolean;
  pane?: boolean;
  compact?: boolean;
  onActivate?: (action: ModalAction) => void;
}

export function ModalActionBar({ actions, selectedIndex, focused = true, pane = false, compact = false, onActivate }: ModalActionBarProps) {
  const { colors } = useTheme();
  if (actions.length === 0) return null;
  return (
    <box
      flexShrink={0}
      flexDirection="row"
      justifyContent="flex-end"
      paddingTop={pane ? 0 : 1}
      gap={pane ? 1 : 0}
      border={pane ? ["top"] : undefined}
      borderColor={pane ? colors.border.default : undefined}
    >
      {actions.map((action, index) => {
        const selected = index === selectedIndex;
        const active = selected && focused;
        const danger = action.variant === "danger" || action.role === "destructive";
        const filled = pane && !action.disabled && action.variant === "primary";
        const labelWidth = Array.from(action.label).length;
        const minWidth = labelWidth % 2 === 0 ? 5 : 6;
        const naturalWidth = Math.max(minWidth, labelWidth);
        const contentWidth = naturalWidth + (naturalWidth - labelWidth) % 2;
        const primary = action.variant === "primary" || action.role === "confirm";
        let foreground = danger ? colors.status.error : primary ? colors.accent.brand : colors.text.primary;
        if (action.disabled || (!pane && !focused)) foreground = colors.text.muted;
        else if (filled) foreground = colors.bg.page;
        else if (active && pane && !danger) foreground = colors.accent.brand;

        let outline = pane ? colors.border.default : colors.bg.popup;
        if (pane && danger && !action.disabled) outline = colors.status.error;
        if (active || filled) outline = active && filled ? colors.text.bright : colors.accent.brand;
        const background = filled ? colors.accent.brand : active ? colors.decoration.subtle : undefined;
        return (
          <Fragment key={action.key}>
            {pane && index === 1 && actions[0]?.variant === "danger" ? <box flexGrow={1} /> : null}
            <box
              id={`modal-action-${action.key}`}
              paddingX={pane ? 0 : 1}
              border={compact ? ["left", "right"] : true}
              borderStyle="single"
              borderColor={outline}
              backgroundColor={pane ? undefined : background}
              onMouseUp={onActivate && !action.disabled ? event => { if (event.button === 0) onActivate(action); } : undefined}
            >
              <box id={`modal-action-label-${action.key}`} minWidth={contentWidth}
                flexDirection="row" justifyContent="center" backgroundColor={pane ? background : undefined}>
                <text fg={foreground}>{action.label}</text>
              </box>
            </box>
          </Fragment>
        );
      })}
    </box>
  );
}
