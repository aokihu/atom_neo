import { useEffect, useRef } from "react";
import { useTerminalIntegration } from "@atom-neo/tui-kit";

/** Terminal title/status/notification bridge for the chat shell. */
export function useTerminalSession(workspace: string, busy: boolean): void {
  const terminal = useTerminalIntegration();
  const busySince = useRef<number | null>(null);

  useEffect(() => {
    terminal.titleFor("Chat", workspace);
  }, [terminal, workspace]);

  useEffect(() => {
    if (busy) {
      if (busySince.current === null) busySince.current = Date.now();
      terminal.working("Working…");
      return;
    }
    if (busySince.current !== null) {
      if (Date.now() - busySince.current >= 5000) terminal.notify("Task finished", "ATOM NEO");
      busySince.current = null;
    }
    terminal.idle("Ready");
  }, [terminal, busy]);

  useEffect(() => () => { terminal.clear(); }, [terminal]);
}
