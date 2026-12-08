import { afterEach, expect, test } from "bun:test";
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer } from "@opentui/core/testing";
import { CoreServerView } from "./core-server-view";
import { SessionView } from "./session-view";
import { BackupView } from "./backup-view";
import type { MenuActions, MenuLaunch, SessionSummary } from "./menu-types";

const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => { while (cleanup.length > 0) await cleanup.pop()!(); });

const sessions: SessionSummary[] = [
  { sessionId: "tui-very-long-session-id-for-display", lastTuiUsedAt: 1_760_000_000_000, initiator: { type: "tui" }, status: "suspended", active: false, attached: false },
  { sessionId: "tui-attached", lastTuiUsedAt: 1_760_000_100_000, initiator: { type: "tui" }, status: "suspended", active: false, attached: true },
  { sessionId: "tui-active", lastTuiUsedAt: 1_760_000_200_000, initiator: { type: "tui" }, status: "active", active: true, attached: false },
];

function actions(overrides: Partial<MenuActions> = {}): MenuActions {
  return {
    theme: "edex",
    gatewayPort: 3000,
    gateway: {},
    hasConfig: () => true,
    validateWorkspace: () => undefined,
    normalizeWorkspace: (path) => path,
    setWorkspace: (path) => path,
    refreshSettings: () => ({ theme: "edex", gatewayPort: 3000 }),
    coreStatus: async () => "online",
    coreTarget: async () => ({ host: "127.0.0.1", port: 3100 }),
    coreStartTarget: () => ({ host: "127.0.0.1", port: 3100 }),
    gatewayStatus: async () => "offline",
    listSessions: async () => sessions,
    deleteSession: async () => {},
    stopCore: async () => {},
    exportBackup: async () => "",
    previewImport: async () => ({ previewId: "preview-1", config: {}, envKeys: [], envAction: "unchanged" }),
    importBackup: async () => "",
    validateBackupPassword: (password) => password.length < 8 ? "Password must be at least 8 characters" : undefined,
    inspectBackup: async () => ({ encrypted: false }),
    ...overrides,
  };
}

async function mount(element: ReactNode, options: { width?: number; height?: number } = {}) {
  const reactEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = reactEnvironment.IS_REACT_ACT_ENVIRONMENT;
  reactEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  const setup = await createTestRenderer({ width: options.width ?? 100, height: options.height ?? 32 });
  const root = createRoot(setup.renderer);
  await act(async () => root.render(element));
  await settle();
  cleanup.push(async () => {
    await act(async () => root.unmount());
    setup.renderer.destroy();
    reactEnvironment.IS_REACT_ACT_ENVIRONMENT = previous;
  });
  async function settle() {
    for (let index = 0; index < 6; index++) {
      await act(async () => { await Bun.sleep(5); });
      await setup.renderOnce();
    }
  }
  const press = async (...keys: string[]) => {
    for (const key of keys) {
      await act(async () => setup.mockInput.pressKey(key));
      await setup.renderOnce();
    }
    await settle();
  };
  return { press, settle, frame: setup.captureCharFrame, renderer: setup.renderer };
}

async function mountHistory(element: ReactNode, options?: { width?: number; height?: number }) {
  const view = await mount(element, options);
  await view.press("ARROW_DOWN", "ARROW_RIGHT");
  return view;
}

test("session and backup screens use the split preview at 100 columns", async () => {
  const session = await mount(
    <SessionView workspace="/tmp/atom" gateway="offline" core="online"
      actions={actions()} onChat={() => {}} onOpen={() => {}} onRefreshStatus={() => {}} onCoreServer={() => {}} onBack={() => {}} />,
  );
  expect(session.frame()).toContain("New Chat");
  expect(session.frame()).toContain("Start a fresh TUI session.");

  const backup = await mount(
    <BackupView workspace="/tmp/atom" gateway="offline" core="online"
      onExport={() => {}} onImport={() => {}} onBack={() => {}} />,
  );
  expect(backup.frame()).toContain("Export");
  expect(backup.frame()).toContain("Includes config.json and .env.");
});

test.each([64, 40])("backup details follow the responsive single-column rules at %i columns", async (width) => {
  const view = await mount(
    <BackupView workspace="/tmp/atom" gateway="offline" core="online"
      onExport={() => {}} onImport={() => {}} onBack={() => {}} />,
    { width, height: 24 },
  );
  if (width >= 64) expect(view.frame()).toContain("config.json + .env");
  else expect(view.frame()).not.toContain("config.json + .env");
});

test("Backup keeps a centered border and footer when the terminal grows or shrinks", async () => {
  const view = await mount(
    <BackupView workspace="/tmp/atom" gateway="offline" core="online"
      onExport={() => {}} onImport={() => {}} onBack={() => {}} />,
    { width: 100, height: 26 },
  );
  const original = view.frame().split("\n");
  expect(original[6]).toMatch(/^ {2}┌─+┐\s*$/);
  expect(original[18]).toContain("Esc back");
  expect(original[19]).toMatch(/^ {2}└─+┘\s*$/);

  await act(async () => view.renderer.resize(160, 52));
  await view.press("ARROW_UP");
  const tall = view.frame().split("\n");
  expect(tall[19]).toMatch(/^ {32}┌─+┐\s*$/);
  expect(tall[31]).toMatch(/^ {32}│.*Esc back.*│\s*$/);
  expect(tall[32]).toMatch(/^ {32}└─+┘\s*$/);
  expect(tall.slice(20, 31).join("\n")).toContain("Return to Home.");

  await act(async () => view.renderer.resize(40, 12));
  await view.press("ARROW_DOWN", "ARROW_UP");
  const short = view.frame().split("\n");
  expect(view.frame()).toContain("▶ ‹ Back");
  expect(short[1]).toMatch(/^ {2}┌─+┐\s*$/);
  expect(short[9]).toContain("Esc back");
  expect(short[10]).toMatch(/^ {2}└─+┘\s*$/);
});

test.each([[80, 24], [40, 18]])("History keeps Last session in the Session page at %i × %i", async (width, height) => {
  const opened: string[] = [];
  const entries: SessionSummary[] = [
    { ...sessions[2]!, sessionId: "gateway-other", initiator: { type: "gateway", clientId: "bot", platform: "test" } },
    { ...sessions[1]!, sessionId: "tui-recent-long-session-for-testing" },
    sessions[0]!,
  ];
  const view = await mount(
    <SessionView workspace="/tmp/atom" gateway="offline" core="online"
      actions={actions({ listSessions: async () => entries })}
      onChat={() => {}} onOpen={id => opened.push(id)} onRefreshStatus={() => {}}
      onCoreServer={() => {}} onBack={() => {}} />,
    { width, height },
  );

  await view.press("ARROW_DOWN");
  expect(view.frame().includes("Last session")).toBe(width >= 80);
  await view.press("RETURN");
  expect(view.frame()).toContain("ATOM NEO / Session");
  expect(view.frame()).toContain("Last session");
  expect(view.frame()).toContain("attached");
  expect(opened).toEqual([]);
  await view.press("RETURN");
  expect(opened).toEqual([entries[1]!.sessionId]);
  await view.press("ESCAPE");
  expect(view.frame()).toContain("▶ History");
});

test("history lists sessions and deletes through MenuActions without opening or going back", async () => {
  const deleted: string[] = [];
  let opened = 0;
  let backs = 0;
  const view = await mountHistory(
    <SessionView
      onChat={() => {}}
      onCoreServer={() => {}}
      workspace="/tmp/atom"
      gateway="offline"
      core="online"
      actions={actions({ deleteSession: async (id) => { deleted.push(id); } })}
      onBack={() => { backs++; }}
      onOpen={() => { opened++; }}
      onRefreshStatus={() => {}}
    />,
  );
  expect(view.frame()).toContain("tui-active");
  expect(view.frame()).toContain("Last session");
  expect(view.frame()).toContain("active");
  await view.press("DELETE");
  expect(view.frame()).toContain("Delete session");
  await view.press("RETURN");
  expect(deleted).toEqual([sessions[0]!.sessionId]);
  expect(opened).toBe(0);
  expect(backs).toBe(0);
});

test("history delete confirmation cancels without deleting or going back", async () => {
  const deleted: string[] = [];
  let opened = 0;
  let backs = 0;
  const view = await mountHistory(
    <SessionView
      onChat={() => {}}
      onCoreServer={() => {}}
      workspace="/tmp/atom"
      gateway="offline"
      core="online"
      actions={actions({ deleteSession: async (id) => { deleted.push(id); } })}
      onBack={() => { backs++; }}
      onOpen={() => { opened++; }}
      onRefreshStatus={() => {}}
    />,
  );
  await view.press("DELETE");
  await view.press("ESCAPE");
  expect(deleted).toEqual([]);
  expect(opened).toBe(0);
  expect(backs).toBe(0);
  expect(view.frame()).not.toContain("Delete session");
});

test("active or attached sessions are not deletable", async () => {
  const deleted: string[] = [];
  const view = await mountHistory(
    <SessionView
      onChat={() => {}}
      onCoreServer={() => {}}
      workspace="/tmp/atom"
      gateway="offline"
      core="online"
      actions={actions({ deleteSession: async (id) => { deleted.push(id); } })}
      onBack={() => {}}
      onOpen={() => {}}
      onRefreshStatus={() => {}}
    />,
  );
  await view.press("ARROW_DOWN", "DELETE");
  expect(view.frame()).toContain("Cannot delete attached session");
  expect(deleted).toEqual([]);
  await view.press("ARROW_DOWN", "DELETE");
  expect(view.frame()).toContain("Cannot delete active session");
  expect(deleted).toEqual([]);
});

test("history shows an unavailable state when Core is offline", async () => {
  const view = await mountHistory(
    <SessionView
      onChat={() => {}}
      onCoreServer={() => {}}
      workspace="/tmp/atom"
      gateway="offline"
      core="offline"
      actions={actions()}
      onBack={() => {}}
      onOpen={() => {}}
      onRefreshStatus={() => {}}
    />,
  );
  expect(view.frame()).toContain("Core is offline");
  expect(view.frame()).not.toContain("tui-active");
});

test("long history lists keep the selection visible", async () => {
  const many: SessionSummary[] = Array.from({ length: 30 }, (_, index) => ({
    sessionId: `session-${String(index).padStart(2, "0")}`,
    lastTuiUsedAt: 1_760_000_000_000 - index,
    initiator: { type: "tui" },
    status: "suspended",
    active: false,
    attached: false,
  }));
  const view = await mountHistory(
    <SessionView
      onChat={() => {}}
      onCoreServer={() => {}}
      workspace="/tmp/atom"
      gateway="offline"
      core="online"
      actions={actions({ listSessions: async () => many })}
      onBack={() => {}}
      onOpen={() => {}}
      onRefreshStatus={() => {}}
    />,
  );
  for (let index = 0; index < 20; index++) await view.press("ARROW_DOWN");
  expect(view.frame()).toContain("▶ session-20");
  expect(view.frame()).not.toContain("session-00");
});

test("narrow layouts truncate long workspace paths", async () => {
  const workspace = "/Volumes/Projects/atom_neo/very/long/workspace/path/that/does/not/fit";
  const view = await mountHistory(
    <SessionView
      onChat={() => {}}
      onCoreServer={() => {}}
      workspace={workspace}
      gateway="offline"
      core="online"
      actions={actions({ listSessions: async () => [] })}
      onBack={() => {}}
      onOpen={() => {}}
      onRefreshStatus={() => {}}
    />,
    { width: 64, height: 24 },
  );
  expect(view.frame()).toContain("…");
  expect(view.frame()).not.toContain(workspace);
});

test("history copies the selected session id through the safe clipboard bridge", async () => {
  const copies: string[] = [];
  const view = await mountHistory(
    <SessionView
      onChat={() => {}}
      onCoreServer={() => {}}
      workspace="/tmp/atom"
      gateway="offline"
      core="online"
      actions={actions()}
      onBack={() => {}}
      onOpen={() => {}}
      onRefreshStatus={() => {}}
    />,
  );
  view.renderer.isOsc52Supported = () => true;
  view.renderer.copyToClipboardOSC52 = (text) => { copies.push(text); return true; };

  await view.press("c");
  expect(copies).toEqual([sessions[0]!.sessionId]);
  expect(view.frame()).toContain(`Copied ${sessions[0]!.sessionId}`);
});

test("history opens a selected session with its Core target", async () => {
  const opened: string[] = [];
  const view = await mountHistory(
    <SessionView
      onChat={() => {}}
      onCoreServer={() => {}}
      workspace="/tmp/atom"
      gateway="offline"
      core="online"
      actions={actions()}
      onBack={() => {}}
      onOpen={(id) => opened.push(id)}
      onRefreshStatus={() => {}}
    />,
  );
  await view.press("RETURN");
  expect(opened).toEqual([sessions[0]!.sessionId]);
});

test("core server stop uses the controlled action and attach returns a launch", async () => {
  let stopped = 0;
  const launches: MenuLaunch[] = [];
  const view = await mount(
    <CoreServerView
      workspace="/tmp/atom"
      gateway="offline"
      core="online"
      actions={actions({
        stopCore: async () => { stopped++; },
        coreStatus: async () => stopped > 0 ? "offline" : "online",
      })}
      onLaunch={(launch) => launches.push(launch)}
      onBack={() => {}}
      onRefreshStatus={() => {}}
    />,
  );
  await view.press("RETURN");
  expect(view.frame()).toContain("Core already running; use Attach Server");
  expect(launches).toEqual([]);
  await view.press("ARROW_DOWN", "RETURN");
  expect(stopped).toBe(1);
  expect(view.frame()).toContain("Core stopped");
  await view.press("ARROW_DOWN", "RETURN");
  expect(launches[0]).toEqual({ kind: "attach", sandbox: "/tmp/atom", host: "127.0.0.1", port: 3100 });
});

test("core stop shows a spinner while shutdown is pending and does not block", async () => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let stopped = false;
  const view = await mount(
    <CoreServerView
      workspace="/tmp/atom"
      gateway="offline"
      core="online"
      actions={actions({
        stopCore: async () => {
          await pending;
          stopped = true;
        },
        coreStatus: async () => stopped ? "offline" : "online",
      })}
      onLaunch={() => {}}
      onBack={() => {}}
      onRefreshStatus={() => {}}
    />,
  );

  await view.press("ARROW_DOWN", "RETURN");
  expect(view.frame()).toContain("Stopping Core…");

  await act(async () => { release(); });
  await view.settle();
  expect(view.frame()).toContain("Core stopped.");
});

test("core server start launches only when offline", async () => {
  const launches: MenuLaunch[] = [];
  const view = await mount(
    <CoreServerView
      workspace="/tmp/atom"
      gateway="offline"
      core="offline"
      actions={actions()}
      onLaunch={(launch) => launches.push(launch)}
      onBack={() => {}}
      onRefreshStatus={() => {}}
    />,
  );
  await view.press("RETURN");
  expect(launches).toEqual([{ kind: "core", sandbox: "/tmp/atom", host: "127.0.0.1", port: 3100 }]);
});
