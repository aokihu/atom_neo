import { useTerminalDimensions } from "@opentui/react";
import { useTheme } from "@atom-neo/tui-kit";
import { truncateByWidth, useMenuSelection } from "./menu-frame";
import type { MenuItem } from "./menu-frame";

type Status = "online" | "offline" | "unknown";

const CARDS = [
  { key: "session", label: "Session", detail: "Chat · History" },
  { key: "gateway", label: "Gateway", detail: "Clients · Port" },
  { key: "configure", label: "Configure", detail: "Providers · Theme" },
  { key: "backup", label: "Backup", detail: "Export · Import" },
] as const;

function glyph(status: Status): string {
  return status === "online" ? "●" : status === "offline" ? "○" : "◌";
}

function workspaceName(workspace: string): string {
  const parts = workspace.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] ?? workspace;
}

function StatusChip({ label, status, width }: { label: string; status: Status; width: number }) {
  const { colors } = useTheme();
  const color = status === "online"
    ? colors.status.success
    : status === "offline"
      ? colors.status.warning
      : colors.text.muted;
  return (
    <text fg={color} wrapMode="none" truncate flexShrink={0}>
      {truncateByWidth(`${glyph(status)} ${label} ${status}`, width)}
    </text>
  );
}

function QuickCard({ index, label, detail, wide }: {
  index: number;
  label: string;
  detail: string;
  wide: boolean;
}) {
  const { colors } = useTheme();
  const selection = useMenuSelection();
  const active = selection?.selected === index;
  return (
    <box
      flexGrow={1}
      flexBasis={0}
      minWidth={0}
      flexDirection="column"
      backgroundColor={active ? colors.decoration.subtle : undefined}
      paddingX={wide ? 1 : 0}
      onMouseOver={() => {
        if (selection && selection.selected !== index) selection.select(index);
      }}
      onMouseDown={() => selection?.activate(index)}
    >
      <text fg={active ? colors.accent.brand : colors.text.bright} wrapMode="none" truncate>{label}</text>
      {wide ? <text fg={colors.text.muted} wrapMode="none" truncate>{detail}</text> : null}
    </box>
  );
}

/** Home-only command deck: brand, status chips and quick cards. */
export function HomeDashboard({ workspace, gateway, core, items }: {
  workspace: string;
  gateway: Status;
  core: Status;
  items: MenuItem[];
}) {
  const { colors } = useTheme();
  const { width } = useTerminalDimensions();
  const wide = width >= 100;
  const showCards = width >= 64;
  const contentWidth = Math.min(96, Math.max(20, width - 4)) - 4;
  const chipWidth = Math.max(8, Math.floor((contentWidth - (wide ? 4 : 2)) / (wide ? 3 : 2)));

  return (
    <box flexDirection="column" marginBottom={1} flexShrink={0}>
      {wide ? (
        <box height={2} flexShrink={0}>
          <ascii-font text="ATOM NEO" font="tiny" color={colors.accent.brand} />
        </box>
      ) : width >= 64 ? (
        <text fg={colors.accent.brand} wrapMode="none" truncate flexShrink={0}>ATOM NEO</text>
      ) : null}
      <box flexDirection="row" gap={2} marginTop={wide ? 1 : 0} flexShrink={0}>
        <StatusChip label="Core" status={core} width={wide ? chipWidth : contentWidth} />
        <StatusChip label="Gateway" status={gateway} width={wide ? chipWidth : contentWidth} />
        {wide ? (
          <text fg={colors.text.muted} wrapMode="none" truncate>
            {truncateByWidth(`ws ${workspaceName(workspace)}`, chipWidth)}
          </text>
        ) : null}
      </box>
      {showCards ? (
        <box flexDirection="row" gap={1} marginTop={1} flexShrink={0}>
          {CARDS.map(card => {
            const index = items.findIndex(item => item.key === card.key);
            if (index < 0) return null;
            return (
              <QuickCard
                key={card.key}
                index={index}
                label={card.label}
                detail={card.detail}
                wide={wide}
              />
            );
          })}
        </box>
      ) : null}
    </box>
  );
}
