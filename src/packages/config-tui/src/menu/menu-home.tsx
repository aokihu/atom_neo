import { useState } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { useTerminalIntegration } from "@atom-neo/tui-kit";
import { MenuScreen } from "./menu-frame";
import type { MenuItem } from "./menu-frame";
import { HomeDashboard } from "./home-dashboard";

const ITEMS: MenuItem[] = [
  { key: "session", label: "Session", detail: "Chat and Core server" },
  { key: "gateway", label: "Gateway", detail: "Workspace-confirmed shortcut" },
  { key: "configure", label: "Configure", detail: "Workspace, providers, theme and Gateway" },
  { key: "backup", label: "Backup", detail: "Export or import sandbox config" },
  { key: "quit", label: "Quit", detail: "Close Atom Neo" },
];

export function MenuHome({ workspace, gateway, core, onSelect, onBack, error }: {
  workspace: string;
  gateway: "online" | "offline" | "unknown";
  core: "online" | "offline" | "unknown";
  onSelect: (key: string) => void;
  onBack: () => void;
  error?: string;
}) {
  const [notice, setNotice] = useState("");
  const { width, height } = useTerminalDimensions();
  const terminal = useTerminalIntegration();
  const cardsPrimary = width >= 80;
  const compactCards = height < 32;

  useKeyboard((event) => {
    if (event.ctrl || event.meta || event.name !== "c") return;
    setNotice(terminal.copy(workspace) ? "Copied workspace" : "Clipboard unavailable");
  });

  return (
    <MenuScreen
      title="Home"
      workspace={workspace}
      gateway={gateway}
      core={core}
      items={ITEMS}
      renderList={!cardsPrimary}
      showPreview={!cardsPrimary}
      brandTitle={!cardsPrimary}
      panelHeight={cardsPrimary && !compactCards ? 27 : undefined}
      onSelect={onSelect}
      onBack={onBack}
      hint="↑/↓ move · Enter open · C copy workspace · Esc quit"
      error={error}
      notice={notice}
    >
      {cardsPrimary ? <HomeDashboard items={ITEMS} width={width} height={height} /> : null}
    </MenuScreen>
  );
}
