import { expect, test } from "bun:test";
import {
  copyToClipboard,
  reportProgramStatus,
  sendNotification,
  setTerminalTitle,
  terminalTitle,
} from "./terminal";
import type { TerminalRenderer } from "./terminal";

function mockRenderer(overrides: Partial<TerminalRenderer> = {}): TerminalRenderer & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    setProgramStatus: (status) => { calls.push(`status:${status.state}`); return true; },
    triggerNotification: (message, title) => { calls.push(`notify:${title}:${message}`); return true; },
    setTerminalTitle: (title) => { calls.push(`title:${title}`); },
    copyToClipboardOSC52: (text) => { calls.push(`copy:${text}`); return true; },
    isOsc52Supported: () => true,
    ...overrides,
  };
}

test("formats the terminal title as ATOM NEO · page · workspace", () => {
  expect(terminalTitle("Configure", "/tmp/atom")).toBe("ATOM NEO · Configure · /tmp/atom");
});

test("reports program status and notifications", () => {
  const renderer = mockRenderer();
  expect(reportProgramStatus(renderer, { state: "working", app: "atom", title: "ATOM NEO", message: "Reloading" })).toBe(true);
  expect(sendNotification(renderer, "Backup finished", "ATOM NEO")).toBe(true);
  expect(setTerminalTitle(renderer, "ATOM NEO · Home · /tmp/atom")).toBe(true);
  expect(renderer.calls).toEqual([
    "status:working",
    "notify:ATOM NEO:Backup finished",
    "title:ATOM NEO · Home · /tmp/atom",
  ]);
});

test("copies via OSC52 and refuses unsupported terminals", () => {
  const renderer = mockRenderer();
  expect(copyToClipboard(renderer, "session-1")).toBe(true);
  expect(renderer.calls).toContain("copy:session-1");

  const unsupported = mockRenderer({ isOsc52Supported: () => false });
  expect(copyToClipboard(unsupported, "session-2")).toBe(false);
  expect(unsupported.calls).toEqual([]);
});

test("missing or throwing renderer APIs are silent", () => {
  expect(reportProgramStatus({}, { state: "done" })).toBe(false);
  expect(sendNotification({}, "message")).toBe(false);
  expect(setTerminalTitle({}, "title")).toBe(false);
  expect(copyToClipboard({}, "text")).toBe(false);

  const throwing: TerminalRenderer = {
    setProgramStatus: () => { throw new Error("no status"); },
    triggerNotification: () => { throw new Error("no notification"); },
    setTerminalTitle: () => { throw new Error("no title"); },
    copyToClipboardOSC52: () => { throw new Error("no clipboard"); },
    isOsc52Supported: () => { throw new Error("no capability"); },
  };
  expect(reportProgramStatus(throwing, { state: "done" })).toBe(false);
  expect(sendNotification(throwing, "message")).toBe(false);
  expect(setTerminalTitle(throwing, "title")).toBe(false);
  expect(copyToClipboard(throwing, "text")).toBe(false);
});
