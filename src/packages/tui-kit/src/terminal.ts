import { useMemo } from "react";
import { useRenderer } from "@opentui/react";
import type { ProgramStatus } from "@opentui/core";

/** Structural subset so tests and unsupported terminals can supply a partial mock. */
export const ATOM_STATUS_ID = "atom";

export type TerminalRenderer = {
  setProgramStatus?: (status: ProgramStatus) => boolean;
  triggerNotification?: (message: string, title?: string) => boolean;
  setTerminalTitle?: (title: string) => void;
  copyToClipboardOSC52?: (text: string) => boolean;
  isOsc52Supported?: () => boolean;
};

export function reportProgramStatus(renderer: TerminalRenderer | null | undefined, status: ProgramStatus): boolean {
  try {
    return renderer?.setProgramStatus?.(status) ?? false;
  } catch {
    return false;
  }
}

export function terminalTitle(page: string, workspace: string): string {
  return `ATOM NEO · ${page} · ${workspace}`;
}

export function setTerminalTitle(renderer: TerminalRenderer | null | undefined, title: string): boolean {
  try {
    if (!renderer?.setTerminalTitle) return false;
    renderer.setTerminalTitle(title);
    return true;
  } catch {
    return false;
  }
}

export function sendNotification(
  renderer: TerminalRenderer | null | undefined,
  message: string,
  title = "ATOM NEO",
): boolean {
  try {
    return renderer?.triggerNotification?.(message, title) ?? false;
  } catch {
    return false;
  }
}

export function copyToClipboard(renderer: TerminalRenderer | null | undefined, text: string): boolean {
  try {
    if (!text || renderer?.isOsc52Supported?.() === false) return false;
    return renderer?.copyToClipboardOSC52?.(text) ?? false;
  } catch {
    return false;
  }
}

/** Capability-safe terminal integration shared by the menu/config and chat shells. */
export function useTerminalIntegration() {
  const renderer = useRenderer() as unknown as TerminalRenderer;
  return useMemo(() => {
    const status = (state: "idle" | "working" | "done" | "error", message: string) =>
      reportProgramStatus(renderer, { id: ATOM_STATUS_ID, state, app: "atom", title: "ATOM NEO", message });
    return {
      idle: (message = "Ready") => status("idle", message),
      working: (message: string) => status("working", message),
      done: (message: string) => status("done", message),
      error: (message: string) => status("error", message),
      blocked: (message: string, kind: "permission" | "question" | "auth" = "question") =>
        reportProgramStatus(renderer, { id: ATOM_STATUS_ID, state: "blocked", app: "atom", title: "ATOM NEO", message, kind }),
      clear: () => reportProgramStatus(renderer, { state: "clear", id: ATOM_STATUS_ID }),
      notify: (message: string, title?: string) => sendNotification(renderer, message, title),
      copy: (text: string) => copyToClipboard(renderer, text),
      titleFor: (page: string, workspace: string) =>
        setTerminalTitle(renderer, terminalTitle(page, workspace)),
    };
  }, [renderer]);
}
