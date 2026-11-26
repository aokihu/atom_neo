import { useEffect, useState } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { useTerminalIntegration } from "@atom-neo/tui-kit";
import { MenuScreen } from "./menu-frame";
import type { MenuItem } from "./menu-frame";
import { HomeDashboard } from "./home-dashboard";

const ITEMS: MenuItem[] = [
  { key: "session", label: "Session", detail: "Chat and Core server" },
  { key: "gateway", label: "Gateway", detail: "Clients, diagnostics and reload" },
  { key: "configure", label: "Configure", detail: "Providers, theme and Gateway" },
  { key: "backup", label: "Backup", detail: "Export or import sandbox config" },
  { key: "quit", label: "Quit", detail: "Close Atom Neo" },
];

export function MenuHome({ workspace, gateway, core, suspended = false, onWorkspace, onSelect, onBack, error, notice: externalNotice }: {
  workspace: string;
  gateway: "online" | "offline" | "unknown";
  core: "online" | "offline" | "unknown";
  suspended?: boolean;
  onWorkspace: () => void;
  onSelect: (key: string) => void;
  onBack: () => void;
  error?: string;
  notice?: string;
}) {
  const [copyNotice, setCopyNotice] = useState("");
  const { width, height } = useTerminalDimensions();
  const terminal = useTerminalIntegration();
  const cardsPrimary = width >= 80;
  const compactCards = height < 32;

  useEffect(() => {
    setCopyNotice("");
  }, [workspace, suspended, externalNotice]);

  useKeyboard((event) => {
    if (suspended || event.ctrl || event.meta) return;
    const key = event.name.toLowerCase();
    if (key === "w") {
      onWorkspace();
      return;
    }
    if (key !== "c") return;
    setCopyNotice(terminal.copy(workspace) ? "Copied workspace" : "Clipboard unavailable");
  });

  return (
    <MenuScreen
      title="Home"
      workspace={workspace}
      gateway={gateway}
      core={core}
      items={ITEMS}
      suspended={suspended}
      renderList={!cardsPrimary}
      showPreview={!cardsPrimary}
      brandTitle={!cardsPrimary}
      panelHeight={cardsPrimary && !compactCards ? 27 : undefined}
      onSelect={onSelect}
      onBack={onBack}
      hint="↑/↓ move · Enter open · W workspace · C copy · Esc quit"
      error={error}
      notice={copyNotice || externalNotice}
    >
      {cardsPrimary ? <HomeDashboard items={ITEMS} width={width} height={height} suspended={suspended} /> : null}
    </MenuScreen>
  );
}
