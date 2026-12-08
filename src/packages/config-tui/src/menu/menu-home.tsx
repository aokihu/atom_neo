import { useEffect, useState } from "react";
import { useKeyboard } from "@opentui/react";
import { useTerminalIntegration } from "@atom-neo/tui-kit";
import { MenuScreen } from "./menu-frame";
import type { MenuItem } from "./menu-frame";

const ITEMS: MenuItem[] = [
  { key: "session", label: "Session", detail: "Start a chat, browse history, or manage Core." },
  { key: "gateway", label: "Gateway", detail: "Manage clients, packages, and diagnostics." },
  { key: "configure", label: "Configure", detail: "Edit providers, models, decisions, and theme." },
  { key: "backup", label: "Backup", detail: "Export or restore workspace configuration." },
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
  const terminal = useTerminalIntegration();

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
      mouseNavigation
      statusInPane
      onSelect={onSelect}
      onBack={onBack}
      hint="↑/↓ move · Enter open · W workspace · C copy · Esc quit"
      error={error}
      notice={copyNotice || externalNotice}
    />
  );
}
