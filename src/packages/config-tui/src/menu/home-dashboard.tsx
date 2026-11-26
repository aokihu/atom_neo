import { useKeyboard } from "@opentui/react";
import { useTheme } from "@atom-neo/tui-kit";
import { useMenuSelection } from "./menu-frame";
import type { MenuItem } from "./menu-frame";

const CARDS = [
  { key: "session", label: "Session", detail: "Chat · History" },
  { key: "gateway", label: "Gateway", detail: "Clients · Port" },
  { key: "configure", label: "Configure", detail: "Providers · Theme" },
  { key: "backup", label: "Backup", detail: "Export · Import" },
  { key: "quit", label: "Quit", detail: "Close Atom Neo" },
] as const;

function QuickCard({ index, label, detail, compact, suspended }: {
  index: number;
  label: string;
  detail: string;
  compact: boolean;
  suspended: boolean;
}) {
  const { colors } = useTheme();
  const selection = useMenuSelection();
  const active = selection?.selected === index;
  return (
    <box
      width="100%"
      flexShrink={0}
      flexDirection="row"
      backgroundColor={active ? colors.decoration.subtle : undefined}
      paddingX={1}
      onMouseOver={() => {
        if (!suspended && selection && selection.selected !== index) selection.select(index);
      }}
      onMouseDown={() => {
        if (!suspended) selection?.activate(index);
      }}
    >
      <text width={2} fg={active ? colors.accent.brand : colors.text.muted} wrapMode="none">
        {active ? "▸" : ""}
      </text>
      {compact ? (
        <box flexDirection="row" flexGrow={1} minWidth={0}>
          <text fg={active ? colors.accent.brand : colors.text.bright} wrapMode="none" truncate>{label}</text>
          <text fg={colors.text.muted} wrapMode="none" truncate>{` · ${detail}`}</text>
        </box>
      ) : (
        <box flexDirection="column" flexGrow={1} minWidth={0}>
          <text fg={active ? colors.accent.brand : colors.text.bright} wrapMode="none" truncate>{label}</text>
          <text fg={colors.text.muted} wrapMode="none" truncate>{detail}</text>
        </box>
      )}
    </box>
  );
}

/** Home-only command deck; at >=80 columns the cards are the sole navigation. */
export function HomeDashboard({ items, width, height, suspended = false }: {
  items: MenuItem[];
  width: number;
  height: number;
  suspended?: boolean;
}) {
  const { colors } = useTheme();
  const selection = useMenuSelection();
  const cardsPrimary = width >= 80;
  const wide = width >= 100;
  const compact = height < 32;

  useKeyboard((event) => {
    if (suspended || !cardsPrimary || !selection) return;
    if (event.ctrl || event.meta || event.shift) return;
    if (event.name === "up" || event.name === "down") {
      const delta = event.name === "up" ? -1 : 1;
      selection.select((selection.selected + delta + items.length) % items.length);
    } else if (event.name === "return" || event.name === "enter") {
      selection.activate(selection.selected);
    }
  });

  if (!cardsPrimary) return null;

  return (
    <box flexDirection="column" flexShrink={0}>
      {wide ? (
        <box height={2} flexShrink={0} marginBottom={1}>
          <ascii-font text="ATOM NEO" font="tiny" color={colors.accent.brand} />
        </box>
      ) : (
        <text fg={colors.accent.brand} wrapMode="none" truncate flexShrink={0} marginBottom={1}>ATOM NEO</text>
      )}
      <box flexDirection="column" marginTop={1} gap={1} flexShrink={0}>
        {CARDS.map(card => {
          const index = items.findIndex(item => item.key === card.key);
          if (index < 0) return null;
          return (
            <QuickCard
              key={card.key}
              index={index}
              label={card.label}
              detail={card.detail}
              compact={compact}
              suspended={suspended}
            />
          );
        })}
      </box>
    </box>
  );
}
