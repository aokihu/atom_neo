import { useEffect, useRef } from "react";
import { useTerminalIntegration } from "@atom-neo/tui-kit";

/** Terminal title/status/notification bridge for the chat shell. */
export function useTerminalSession(workspace: string, busy: boolean): void {
  const terminal = useTerminalIntegration();
  const wasBusy = useRef(false);

  useEffect(() => {
    terminal.titleFor("Chat", workspace);
  }, [terminal, workspace]);

  useEffect(() => {
    if (busy) {
      wasBusy.current = true;
      terminal.working("Working…");
      return;
    }
    if (wasBusy.current) terminal.notify("Task finished", "ATOM NEO");
    wasBusy.current = false;
    terminal.idle("Ready");
  }, [terminal, busy]);

  useEffect(() => () => { terminal.clear(); }, [terminal]);
}
