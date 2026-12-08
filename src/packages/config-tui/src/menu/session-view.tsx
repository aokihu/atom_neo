import { useState } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { MenuScreen } from "./menu-frame";
import type { MenuItem, ServiceState } from "./menu-frame";
import { useSessionHistory } from "./history-view";
import type { MenuActions } from "./menu-types";

const ITEMS: MenuItem[] = [
  { key: "new", label: "New Chat", detail: "Start a fresh TUI session." },
  { key: "history", label: "History", detail: "Enter to browse sessions." },
  { key: "core", label: "Core Server", detail: "Start, stop, or attach Core in this workspace." },
  { key: "back", label: "‹ Back", detail: "Return to Home." },
];

export function SessionView({ workspace, gateway, core, actions, error, onChat, onOpen, onRefreshStatus, onCoreServer, onBack }: {
  workspace: string;
  gateway: ServiceState;
  core: ServiceState;
  actions: MenuActions;
  error?: string;
  onChat: () => void;
  onOpen: (sessionId: string) => void;
  onRefreshStatus: () => void;
  onCoreServer: () => void;
  onBack: () => void;
}) {
  const [selected, setSelected] = useState(0);
  const [paneFocused, setPaneFocused] = useState(false);
  const { height } = useTerminalDimensions();
  const history = useSessionHistory({
    visible: ITEMS[selected]?.key === "history", focused: paneFocused, core, actions, onOpen, onRefreshStatus,
  });

  useKeyboard(event => {
    if (!history.dialog && paneFocused && event.name === "left") setPaneFocused(false);
  });

  return (
    <>
      <MenuScreen title="Session" workspace={workspace} gateway={gateway} core={core} items={ITEMS}
        selectedIndex={selected} onSelectionChange={setSelected}
        paneFocused={paneFocused} suspended={Boolean(history.dialog)} error={error}
        renderPane={(item, width) => item.key === "history" ? history.pane(width, Math.max(1, height - 12)) : undefined}
        onEnterPane={key => { if (key === "history") setPaneFocused(true); }}
        onSelect={key => {
          if (key === "history") setPaneFocused(true);
          else if (key === "new") onChat();
          else if (key === "core") onCoreServer();
          else onBack();
        }}
        onBack={() => paneFocused ? setPaneFocused(false) : onBack()}
        hint={paneFocused ? "↑/↓ move · Enter open · C copy ID · Del delete · Esc menu" : "↑/↓ move · Enter open · → pane · Esc back"}
      />
      {history.dialog}
    </>
  );
}
