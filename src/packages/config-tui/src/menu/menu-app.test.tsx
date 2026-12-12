import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot } from "@opentui/react";
import { RGBA } from "@opentui/core";
import type { BoxRenderable } from "@opentui/core";
import { createTestRenderer } from "@opentui/core/testing";
import { DEFAULT_PROFILES, stringWidth } from "@atom-neo/shared";
import { MenuApp } from "./menu-app";
import { getMenuTheme } from "./menu-theme";
import { MenuChromeProvider, MenuScreen, menuContentWidth } from "./menu-frame";
import { breadcrumbFor, pageTitleFor } from "./menu-routes";
import type { MenuActions } from "./menu-types";

const cleanup: Array<() => Promise<void>> = [];
const tempDirs: string[] = [];

afterEach(async () => {
  while (cleanup.length > 0) await cleanup.pop()!();
  while (tempDirs.length > 0) rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function actions(overrides: Partial<MenuActions> = {}): MenuActions {
  return {
    theme: "edex",
    gatewayPort: 3000,
    gateway: { catalog: { list: async () => [], install: async () => "installed" } },
    hasConfig: () => true,
    validateWorkspace: () => undefined,
    normalizeWorkspace: (path) => path,
    setWorkspace: (path) => path,
    refreshSettings: () => ({ theme: "edex", gatewayPort: 3000 }),
    coreStatus: async () => "offline",
    coreTarget: async () => ({ host: "127.0.0.1", port: 3100 }),
    coreStartTarget: () => ({ host: "127.0.0.1", port: 3100 }),
    gatewayStatus: async () => "offline",
    listSessions: async () => [],
    deleteSession: async () => {},
    stopCore: async () => {},
    exportBackup: async () => "exported",
    previewImport: async () => ({ previewId: "preview-1", config: {}, envKeys: [], envAction: "unchanged" }),
    importBackup: async () => "imported",
    validateBackupPassword: (password) => password.length < 8 ? "Password must be at least 8 characters" : undefined,
    inspectBackup: async () => ({ encrypted: false }),
    ...overrides,
  };
}

async function mount(options: {
  initialRoute?: "home" | "configure" | "gateway";
  initialError?: string;
  sandbox?: string;
  version?: string;
  width?: number;
  height?: number;
  actions?: MenuActions;
} = {}) {
  const sandbox = options.sandbox ?? "/tmp/atom-menu";
  const reactEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = reactEnvironment.IS_REACT_ACT_ENVIRONMENT;
  reactEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  const setup = await createTestRenderer({ width: options.width ?? 100, height: options.height ?? 32 });
  const root = createRoot(setup.renderer);
  const launches: Array<unknown> = [];
  await act(async () => root.render(
    <MenuApp
      sandbox={sandbox}
      initialRoute={options.initialRoute}
      initialError={options.initialError}
      version={options.version}
      actions={options.actions ?? actions()}
      onExit={(launch) => { launches.push(launch); }}
    />,
  ));
  await settle();
  cleanup.push(async () => {
    await act(async () => root.unmount());
    setup.renderer.destroy();
    reactEnvironment.IS_REACT_ACT_ENVIRONMENT = previous;
  });

  async function settle() {
    for (let index = 0; index < 4; index++) {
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

  const pressShift = async (key: string) => {
    await act(async () => setup.mockInput.pressKey(key, { shift: true }));
    await setup.renderOnce();
    await settle();
  };

  const type = async (value: string) => {
    await act(async () => setup.mockInput.pasteBracketedText(value));
    await settle();
  };

  const moveMouse = async (x: number, y: number) => {
    await act(async () => { await setup.mockMouse.moveTo(x, y); });
    await settle();
  };

  const clickMouse = async (x: number, y: number) => {
    await act(async () => { await setup.mockMouse.click(x, y); });
    await settle();
  };

  return { press, pressShift, type, moveMouse, clickMouse, frame: setup.captureCharFrame, launches, renderer: setup.renderer };
}

async function openConfigureItem(app: Awaited<ReturnType<typeof mount>>, label: string) {
  const labels = ["Providers", "Model Profiles", "Decisions", "Theme", "Gateway", "Save", "‹ Back"];
  const current = app.frame().split("\n").find(line => line.includes("▶"))?.split("▶")[1]?.trim();
  const index = labels.findIndex(item => current?.startsWith(item));
  expect(index).toBeGreaterThanOrEqual(0);
  const delta = labels.indexOf(label) - index;
  await app.press(...Array.from({ length: Math.abs(delta) }, () => delta < 0 ? "ARROW_UP" : "ARROW_DOWN"), "RETURN");
}

async function mountNode(element: ReactNode) {
  const reactEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = reactEnvironment.IS_REACT_ACT_ENVIRONMENT;
  reactEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  const setup = await createTestRenderer({ width: 40, height: 24 });
  const root = createRoot(setup.renderer);
  await act(async () => root.render(element));
  for (let index = 0; index < 4; index++) {
    await act(async () => { await Bun.sleep(5); });
    await setup.renderOnce();
  }
  cleanup.push(async () => {
    await act(async () => root.unmount());
    setup.renderer.destroy();
    reactEnvironment.IS_REACT_ACT_ENVIRONMENT = previous;
  });
  return { frame: setup.captureCharFrame };
}

test("Home uses one graphite header with a single service status row", async () => {
  const app = await mount();
  const frame = app.frame();
  expect(frame).toContain("ATOM NEO / Home");
  expect(frame).toContain("workspace: /tmp/atom-menu");
  expect(frame).toContain("▌ Session");
  for (const item of ["Gateway", "Configure", "Backup", "Quit"]) expect(frame).toContain(item);
  expect(frame).toContain("Start a chat, browse history, or manage Core.");
  expect(frame).not.toContain("Service status");
  expect((frame.match(/ATOM NEO/g) ?? [])).toHaveLength(1);
  expect((frame.match(/Gateway:/g) ?? [])).toHaveLength(1);
  const lines = frame.split("\n");
  expect(lines[6]).toMatch(/^ {2}┌─+┐\s*$/);
  expect(lines[7]).toMatch(/^ {2}│.*ATOM NEO \/ Home.*│\s*$/);
  expect(lines[25]).toMatch(/^ {2}└─+┘\s*$/);
});

test("Home Shift+W applies a valid workspace and refreshes the shell", async () => {
  const { a, b } = workspaceSandboxes("edex", "nord");
  const app = await mount({ sandbox: a, actions: workspaceActions(a, b, "edex", "nord") });
  app.renderer.isOsc52Supported = () => true;
  app.renderer.copyToClipboardOSC52 = () => true;

  await app.pressShift("c");
  expect(app.frame()).toContain("Copied workspace");

  await app.pressShift("w");
  expect(app.frame()).toContain("ATOM NEO · Workspace");
  await app.press(...clearInputKeys(a));
  await app.type(b);
  await app.press("RETURN");

  expect(app.frame()).not.toContain("ATOM NEO · Workspace");
  expect(app.frame()).toContain("Workspace changed");
  expect(app.frame()).not.toContain("Copied workspace");
  expect(app.frame()).toContain("workspace:");

  await app.press("ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN");
  expect(app.frame()).toContain("Current: nord");
});

test("Home W with the same workspace closes without reloading", async () => {
  const { a, b } = workspaceSandboxes("edex", "nord");
  const app = await mount({ sandbox: a, actions: workspaceActions(a, b, "edex", "nord") });

  await app.press("w");
  expect(app.frame()).toContain("ATOM NEO · Workspace");
  await app.press("RETURN");
  expect(app.frame()).not.toContain("ATOM NEO · Workspace");
  expect(app.frame()).not.toContain("Workspace changed");
});

test("Home W shows an invalid workspace inline", async () => {
  const { a, b } = workspaceSandboxes("edex", "nord");
  const app = await mount({
    sandbox: a,
    actions: workspaceActions(a, b, "edex", "nord", {
      validateWorkspace: (path) => path === "/missing" ? "Workspace does not exist" : undefined,
    }),
  });

  await app.press("w");
  await app.press(...clearInputKeys(a));
  await app.type("/missing");
  await app.press("RETURN");
  expect(app.frame()).toContain("Workspace does not exist");
});

test("breadcrumbFor only returns parent context not represented by the title", () => {
  for (const route of [
    { name: "home" }, { name: "session" }, { name: "core-server" },
    { name: "configure" }, { name: "backup" },
    { name: "backup-export" }, { name: "backup-import" },
  ] as const) {
    expect(breadcrumbFor(route)).toBeUndefined();
  }
  expect(breadcrumbFor({ name: "gateway-real", back: "configure" })).toBe("Home / Configure / Gateway");
  expect(breadcrumbFor({ name: "gateway-real", back: "home" })).toBeUndefined();
  expect(pageTitleFor({ name: "core-server" })).toBe("Session / Core Server");
});

test.each([100, 80, 64, 40])("Home and Session align their service status and headers at %i columns", async (width) => {
  const app = await mount({ version: "1.2.3", width, height: width === 40 ? 18 : 24 });
  const frame = app.frame();
  const lines = frame.split("\n");
  const title = lines.findIndex(line => line.includes("ATOM NEO / Home"));
  expect(lines[title]).toMatch(/v1\.2\.3 +│\s*$/);
  expect(lines[title + 1]).toContain("workspace:");
  expect(lines.filter(line => line.includes("workspace:"))).toHaveLength(1);
  expect(lines.filter(line => line.includes("Gateway:"))).toHaveLength(1);
  expect(lines[title + 2]).toMatch(/─+/);
  const statusRow = title + 3;
  expect(lines[statusRow]).toMatch(/Gateway: offline\s+Core: offline/);
  expect(lines[statusRow]!.indexOf("Gateway:")).toBe(lines[title + 1]!.indexOf("workspace:"));
  expect(frame).toContain("Esc quit");

  await app.press("RETURN");
  const session = app.frame().split("\n");
  expect(session[title]).toContain("ATOM NEO / Session");
  expect(session[statusRow]).toBe(lines[statusRow]);
  expect(session.filter(line => line.includes("Gateway:"))).toHaveLength(1);
});

function assertTitleOwnsContext(frame: string, title: string, absentCrumb: string) {
  const lines = frame.split("\n");
  const index = lines.findIndex(line => line.includes(title));
  expect(index).toBeGreaterThanOrEqual(0);
  expect(lines[index + 1]).toContain("workspace:");
  expect(lines.some(line => line.includes(absentCrumb))).toBe(false);
}

test("title-owned pages render no breadcrumb", async () => {
  const session = await mount();
  await session.press("RETURN");
  assertTitleOwnsContext(session.frame(), "ATOM NEO / Session", "Home / Session");

  const history = await mount();
  await history.press("RETURN", "ARROW_DOWN", "RETURN");
  assertTitleOwnsContext(history.frame(), "ATOM NEO / Session", "Home / Session");

  const core = await mount();
  await core.press("RETURN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  assertTitleOwnsContext(core.frame(), "ATOM NEO / Session / Core Server", "Home / Session");

  const backup = await mount();
  await backup.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  assertTitleOwnsContext(backup.frame(), "ATOM NEO / Backup", "Home / Backup");

  const configure = await mount({ initialRoute: "configure" });
  assertTitleOwnsContext(configure.frame(), "ATOM NEO / Configure", "Home / Configure");
});

test("Home Gateway opens GatewayModal directly", async () => {
  const app = await mount();
  await app.press("ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("Gateway Clients");
  expect(app.frame()).not.toContain("Home / Gateway");
  expect(app.frame()).not.toContain("Continue to Gateway");
  await app.press("ESCAPE");
  expect(app.frame()).toContain("ATOM NEO / Home");
});

test("Gateway Shift+W handles same, invalid and changed workspaces", async () => {
  const { a, b } = workspaceSandboxes("edex", "nord");
  const app = await mount({
    sandbox: a,
    actions: workspaceActions(a, b, "edex", "nord", {
      validateWorkspace: (path) => path === "/missing" ? "Workspace does not exist" : undefined,
    }),
  });
  await app.press("ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("Gateway Clients");

  await app.pressShift("w");
  expect(app.frame()).toContain("ATOM NEO · Workspace");
  await app.press("RETURN");
  expect(app.frame()).not.toContain("ATOM NEO · Workspace");
  expect(app.frame()).not.toContain("Workspace changed");

  await app.pressShift("w");
  await app.press(...clearInputKeys(a));
  await app.type("/missing");
  await app.press("RETURN");
  expect(app.frame()).toContain("Workspace does not exist");
  await app.press("ESCAPE");

  await app.pressShift("w");
  await app.press(...clearInputKeys(a));
  await app.type(b);
  await app.press("RETURN");
  expect(app.frame()).not.toContain("ATOM NEO · Workspace");
  expect(app.frame()).toContain("Gateway Clients");
  expect(app.frame()).toContain("Workspace changed");
});

test("gateway-real renders Home / Configure / Gateway", async () => {
  const app = await mount({ initialRoute: "gateway" });
  expect(app.frame()).toContain("Gateway Clients");
  expect(app.frame()).toContain("Home / Configure / Gateway");
});

test("empty breadcrumb renders workspace directly below the title", async () => {
  const view = await mountNode(
    <MenuChromeProvider version="1.2.3">
      <MenuScreen
        title="Home"
        workspace="/tmp/atom"
        gateway="offline"
        core="online"
        items={[{ key: "back", label: "‹ Back" }]}
        onSelect={() => {}}
        onBack={() => {}}
        hint="Esc back"
      />
    </MenuChromeProvider>,
  );
  const lines = contentLines(view.frame());
  const title = lines.findIndex(line => line.includes("ATOM NEO / Home"));
  expect(lines[title + 1]?.startsWith("workspace:")).toBe(true);
  expect(lines.filter(line => line === "Home")).toHaveLength(0);
});

test("atom config gateway opens Configure with a missing-config notice", async () => {
  const configured = await mount({ initialRoute: "configure" });
  expect(configured.frame()).toContain("ATOM NEO / Configure");
  expect(configured.frame()).not.toContain("Workspace path");
  expect(configured.frame()).toContain("Providers (0)");

  const unconfigured = await mount({
    initialRoute: "gateway",
    actions: actions({ hasConfig: () => false }),
  });
  expect(unconfigured.frame()).toContain("ATOM NEO / Configure");
  expect(unconfigured.frame()).toContain("No config.json in /tmp/atom-menu. Configure it first.");
  expect(unconfigured.frame()).not.toContain("ATOM NEO · Workspace");
  expect(unconfigured.frame()).not.toContain("Workspace path");
});

test("atom config opens the flat Configure menu without Advanced", async () => {
  const app = await mount({ initialRoute: "configure" });
  const frame = app.frame();
  expect(frame).toContain("ATOM NEO / Configure");
  expect(frame).not.toContain("Workspace path");
  expect(frame).toContain("Providers (0)");
  expect(frame).toContain("Model Profiles");
  expect(frame).toContain("Decisions");
  expect(frame).toContain("Theme");
  expect(frame).toContain("Gateway ›");
  expect(frame).toContain("Save");
  expect(frame).not.toContain("Save & Exit");
  expect(frame).not.toContain("Advanced configuration");
  expect(app.frame()).toContain("Providers");
  expect(app.frame()).toContain("No providers configured yet.");
});

test("Configure Providers uses the split list and live provider preview", async () => {
  const app = await mount({ initialRoute: "configure", version: "9.9.9" });
  await app.press("RETURN");
  expect(app.frame()).toContain("ATOM NEO / Configure / Providers & Models");
  expect(app.frame()).toContain("v9.9.9");
  expect(app.frame()).toContain("+ Add Provider");
  expect(app.frame()).toContain("Choose a preset or a custom endpoint.");
  await app.press("ESCAPE");
  expect(app.frame()).toContain("ATOM NEO / Configure");
});

test("Configure Theme stays open while selecting themes and saves on Save", async () => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-theme-stay-"));
  tempDirs.push(sandbox);
  writeFileSync(join(sandbox, "config.json"), JSON.stringify({ version: 2, tui: { theme: "edex" } }));
  const app = await mount({ sandbox, initialRoute: "configure" });

  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("ATOM NEO / Configure");
  expect(app.frame()).toContain("Current: edex");

  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("ATOM NEO / Configure");
  expect(app.frame()).toContain("Current: dracula");
  expect(app.frame()).toContain("background #282a36");

  await app.press("ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("ATOM NEO / Configure");
  expect(app.frame()).toContain("Current: nord");
  expect(app.frame()).toContain("background #2e3440");

  await app.press("ESCAPE");
  expect(app.frame()).toContain("ATOM NEO / Configure");
  expect(app.frame()).toContain("▶ Theme");
  expect(app.frame()).toContain("Current: nord");

  await openConfigureItem(app, "Save");
  expect(app.frame()).toContain("Review changes before writing.");
  expect(app.frame()).toContain('tui.theme: "nord"');
  await app.press("RETURN");
  expect(JSON.parse(readFileSync(join(sandbox, "config.json"), "utf8")).tui.theme).toBe("nord");
});

test("Configure Add Provider previews common presets and offers a custom endpoint", async () => {
  const app = await mount({ initialRoute: "configure" });
  await app.press("RETURN", "RETURN", "ARROW_DOWN");
  expect(app.frame()).toContain("Provider presets");
  expect(app.frame()).toContain("ANTHROPIC_API_KEY");
  expect(app.frame()).toContain("OpenRouter Jev");
  const { root, currentRenderBuffer } = app.renderer;
  const primary = root.findDescendantById("modal-action-use") as BoxRenderable;
  const secondary = root.findDescendantById("modal-action-cancel") as BoxRenderable;
  const { colors } = getMenuTheme("edex");
  const accent = RGBA.fromHex(colors.accent.brand);
  expect(primary.y).toBe(secondary.y);
  expect(primary.height).toBe(secondary.height);
  const fillRows = currentRenderBuffer.getSpanLines().slice(primary.y, primary.y + primary.height)
    .map(line => line.spans.some(span => span.bg.equals(accent)));
  expect(fillRows).toEqual([false, true, false]);
  await app.press("TAB");
  expect(primary.borderColor.equals(RGBA.fromHex(colors.text.bright))).toBe(true);
  await app.press("ARROW_LEFT");
  expect(secondary.borderColor.equals(accent)).toBe(true);
  await app.press("TAB");
  await app.press("ARROW_UP", "ARROW_UP", "RETURN");
  expect(app.frame()).toContain("Provider ID");
  await app.press("ESCAPE");
  await app.press("ESCAPE");
  expect(app.frame()).toContain("ATOM NEO / Configure / Providers & Models");
  expect(app.frame()).toContain("+ Add Provider");
});

test("Provider Apply preserves credentials in the draft until Configure Save", async () => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-provider-draft-"));
  tempDirs.push(sandbox);
  const configPath = join(sandbox, "config.json");
  const envPath = join(sandbox, ".env");
  const config = JSON.stringify({ version: 2, providers: {
    deepseek: { apiKeyEnv: "$DEEPSEEK_API_KEY", models: ["local"] },
  } });
  writeFileSync(configPath, config);
  writeFileSync(envPath, "DEEPSEEK_API_KEY=previous-test-value\n");
  const app = await mount({ sandbox, initialRoute: "configure" });

  await app.press("RETURN", "RETURN");
  expect(app.frame()).toMatch(/API Key\s+Configured/);
  await app.press(...Array.from({ length: 6 }, () => "ARROW_DOWN"), "RETURN");
  const key = "updated-test-provider-key";
  await app.type(key);
  expect(app.frame()).toContain("••••");
  expect(app.frame()).not.toContain(key);
  await app.press("RETURN");
  const lines = app.frame().split("\n");
  const buttonRow = lines.findIndex(line => line.includes("Apply"));
  expect(buttonRow).toBeGreaterThanOrEqual(0);
  await app.clickMouse(lines[buttonRow]!.indexOf("Apply") + 1, buttonRow);
  expect(app.frame()).toMatch(/API Key\s+Configured/);
  expect(readFileSync(configPath, "utf8")).toBe(config);
  expect(readFileSync(envPath, "utf8")).toBe("DEEPSEEK_API_KEY=previous-test-value\n");

  await app.press("ESCAPE");
  await openConfigureItem(app, "Save");
  expect(app.frame()).toContain("Review changes before writing.");
  expect(app.frame()).toContain("DEEPSEEK_API_KEY");
  expect(app.frame()).not.toContain(key);
  await app.press("RETURN");
  expect(readFileSync(envPath, "utf8")).toContain(`DEEPSEEK_API_KEY=${key}`);
});

test("a narrow terminal can configure a local Ollama preset without credentials", async () => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-ollama-"));
  tempDirs.push(sandbox);
  const app = await mount({ sandbox, initialRoute: "configure", width: 40, height: 18 });
  await app.press("RETURN", "RETURN", ...Array.from({ length: 5 }, () => "ARROW_DOWN"));
  expect(app.frame()).toContain("▶ Ollama");
  await app.press("RETURN", ...Array.from({ length: 6 }, () => "ARROW_DOWN"));
  expect(app.frame()).toMatch(/API Key\s+▌Optional/);
  await app.press("ARROW_DOWN", "ARROW_DOWN", "RETURN", "RETURN");
  expect(app.frame()).toContain("Model name");
  await app.type("llama3.2");
  await app.press("RETURN", "ESCAPE");
  await app.press("TAB", "RETURN");
  expect(app.frame()).toContain("ollama");
  await app.press("ESCAPE");
  await openConfigureItem(app, "Save");
  await app.press("RETURN");
  const saved = JSON.parse(readFileSync(join(sandbox, "config.json"), "utf8"));
  expect(saved.providers.ollama).toMatchObject({
    baseUrl: "http://localhost:11434/v1", protocol: "openai-compatible", models: ["llama3.2"], apiKeyEnv: "",
  });
  expect(saved.providerProfiles.basic).toBe("ollama/llama3.2");
});

test("Provider removal checks references and persists with Configure Save", async () => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-provider-remove-"));
  tempDirs.push(sandbox);
  const path = join(sandbox, "config.json");
  const env = join(sandbox, ".env");
  const original = JSON.stringify({
    providers: {
      deepseek: { apiKeyEnv: "$DEEPSEEK_API_KEY", models: ["chat"] },
      openai: { apiKeyEnv: "$OPENAI_API_KEY", models: ["other"] },
    },
    providerProfiles: { advanced: "deepseek/chat", balanced: "openai/other", basic: "openai/other" },
  });
  writeFileSync(path, original);
  writeFileSync(env, "DEEPSEEK_API_KEY=old-key\n");
  const app = await mount({ sandbox, initialRoute: "configure" });

  await app.press("RETURN", "RETURN", "TAB", "ARROW_LEFT", "ARROW_LEFT", "RETURN");
  expect(app.frame()).toContain("Remove deepseek?");
  expect(app.frame()).toContain("Used by: advanced");
  await app.press("ARROW_RIGHT", "RETURN", "ESCAPE");
  await app.press("ESCAPE");
  await openConfigureItem(app, "Model Profiles");
  await app.press("RETURN", "ARROW_DOWN", "RETURN", "TAB", "RETURN");
  await openConfigureItem(app, "Providers");
  await app.press("RETURN", "TAB", "ARROW_LEFT", "ARROW_LEFT", "RETURN");
  expect(app.frame()).toContain("Stored credentials are kept.");
  await app.press("ARROW_RIGHT", "RETURN");
  expect(app.frame()).not.toContain("deepseek");
  expect(readFileSync(path, "utf8")).toBe(original);
  await app.press("ESCAPE");
  await openConfigureItem(app, "Save");
  expect(app.frame()).toContain("providers.deepseek");
  expect(app.frame()).not.toContain("old-key");
  await app.press("RETURN");
  const saved = JSON.parse(readFileSync(path, "utf8"));
  expect(Object.keys(saved.providers)).toEqual(["openai"]);
  expect(saved.providerProfiles.advanced).toBe("openai/other");
  expect(readFileSync(env, "utf8")).toContain("DEEPSEEK_API_KEY=old-key");
});

test("Configure edits Model Profiles and Decisions in the right pane", async () => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-inline-editors-"));
  tempDirs.push(sandbox);
  const configPath = join(sandbox, "config.json");
  const config = JSON.stringify({ version: 2, providers: {
    deepseek: { apiKeyEnv: "$DEEPSEEK_API_KEY", models: ["local-a", "local-b"] },
  }, providerProfiles: { advanced: "deepseek/local-a", balanced: "deepseek/local-a", basic: "deepseek/local-a", fast: "deepseek/local-a" } });
  writeFileSync(configPath, config);
  const app = await mount({ sandbox, initialRoute: "configure" });
  await app.press("ARROW_DOWN", "ARROW_RIGHT", "RETURN");
  expect(app.frame()).toMatch(/Advanced\s+▌deepseek\/local-a\s+▴/);
  expect(app.frame()).toMatch(/deepseek\/local-a\s+✓/);
  await app.press("ARROW_DOWN");
  expect(app.frame()).toMatch(/▶ deepseek\/local-b/);
  await app.press("ESCAPE");
  expect(app.frame()).toMatch(/Advanced\s+▌deepseek\/local-a\s+▾/);
  await app.press("RETURN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toMatch(/Advanced\s+▌deepseek\/local-b\s+▾/);
  await app.press("ESCAPE");
  expect(app.frame()).toMatch(/Advanced\s+deepseek\/local-a\s+▾/);
  await app.press("RETURN", "RETURN", "ARROW_DOWN", "RETURN", "TAB", "RETURN");
  expect(app.frame()).toMatch(/Advanced\s+deepseek\/local-b\s+▾/);

  await app.press("ARROW_DOWN", "RETURN", "RETURN", "ARROW_UP", "RETURN");
  expect(app.frame()).toMatch(/Fast model\s+▌Use Basic\s+▾/);
  await app.press("ARROW_DOWN", "RETURN", "ARROW_UP", "RETURN", "TAB", "RETURN");
  expect(app.frame()).toMatch(/Prediction\s+Jev\s+▾/);
  expect(readFileSync(configPath, "utf8")).toBe(config);

  await openConfigureItem(app, "Save");
  expect(app.frame()).toContain("Review changes before writing.");
  await app.press("RETURN");
  const saved = JSON.parse(readFileSync(configPath, "utf8"));
  expect(saved.providerProfiles.advanced).toBe("deepseek/local-b");
  expect(saved.providerProfiles.fast).toBeUndefined();
  expect(saved.decisionMode.prediction).toBe("jev");
});

test("Configure floats a one-option dropdown over the next value without moving the form", async () => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-dropdown-overlay-"));
  tempDirs.push(sandbox);
  writeFileSync(join(sandbox, "config.json"), JSON.stringify({
    providers: { deepseek: { models: ["local"] } },
    providerProfiles: { balanced: "deepseek/local", basic: "deepseek/basic-legacy" },
  }));
  const app = await mount({ sandbox, initialRoute: "configure" });
  await app.press("ARROW_DOWN", "RETURN", "ARROW_DOWN");
  const collapsed = app.frame().split("\n");
  const balanced = collapsed.findIndex(line => line.includes("Balanced"));
  const basic = collapsed.findIndex(line => line.includes("Basic"));
  const apply = collapsed.findIndex(line => line.includes("Apply"));
  expect(collapsed[basic]).toContain("deepseek/basic-legacy");

  await app.clickMouse(collapsed[balanced]!.indexOf("▾"), balanced);
  const open = app.frame().split("\n");
  expect(open[balanced]).toContain("▴");
  expect(open[basic]).toMatch(/Basic\s+▶ deepseek\/local\s+✓/);
  expect(open[apply]).toBe(collapsed[apply]);

  await app.press("ESCAPE");
  expect(app.frame().split("\n")[basic]).toBe(collapsed[basic]);
});

test.each([[100, 34], [80, 24], [64, 24], [40, 18]])("Configure keeps the last profile dropdown and actions visible at %ix%i", async (width, height) => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-dropdown-size-"));
  tempDirs.push(sandbox);
  writeFileSync(join(sandbox, "config.json"), JSON.stringify({
    providers: { deepseek: { models: ["alpha-model", "beta-model", "charlie-model", "delta-model", "echo-model", "foxtrot-model"] } },
    providerProfiles: { basic: "deepseek/alpha-model" },
  }));
  const app = await mount({ sandbox, initialRoute: "configure", width, height });
  await app.press("ARROW_DOWN", "RETURN", "ARROW_DOWN", "ARROW_DOWN");
  const collapsed = app.frame().split("\n");
  const basic = collapsed.findIndex(line => line.includes("Basic"));
  const apply = collapsed.findIndex(line => line.includes("Apply"));
  await app.press("RETURN", "ARROW_DOWN");
  const open = app.frame().split("\n");
  const candidate = open.findIndex(line => line.includes("▶ deepseek/beta"));
  expect(open[basic]).toMatch(/Basic\s+▌.*▴/);
  expect(open[apply]).toBe(collapsed[apply]);
  expect(candidate).toBeGreaterThanOrEqual(0);
  if (height === 18) expect(candidate).toBeLessThan(basic);
  await app.press("RETURN");
  expect(app.frame()).toMatch(/Basic\s+▌deepseek\/beta.*▾/);
});

test.each([100, 80])("Configure Theme previews on move and applies only on Enter at %i columns", async width => {
  const app = await mount({ initialRoute: "configure", width });
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("Preview:");
  expect(app.frame()).toContain("Preview: edex");
  expect(app.frame()).toContain("Current: edex");
  expect(app.frame()).toContain("background #11151C");

  await app.press("ARROW_DOWN");
  expect(app.frame()).toContain("ATOM NEO / Configure");
  expect(app.frame()).toContain("Preview: github-dark");
  expect(app.frame()).toContain("Current: edex");
  expect(app.frame()).toContain("background #0d1117");

  await app.press("ESCAPE");
  expect(app.frame()).toContain("Current: edex");

  await openConfigureItem(app, "Theme");
  await app.press("ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("ATOM NEO / Configure");
  expect(app.frame()).toContain("Preview: github-dark");
  expect(app.frame()).toContain("Current: github-dark");
});

test("Configure W is ignored inside wizard forms and text inputs", async () => {
  const app = await mount({ initialRoute: "configure" });

  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("ATOM NEO / Configure");
  await app.press("w");
  expect(app.frame()).not.toContain("ATOM NEO · Workspace");
  await app.press("ESCAPE");

  await openConfigureItem(app, "Providers");
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("Provider ID");
  await app.type("w");
  expect(app.frame()).not.toContain("ATOM NEO · Workspace");
  expect(app.frame()).toContain("w");
});

test("configure Gateway opens the shared GatewayModal", async () => {
  const app = await mount({ initialRoute: "configure" });
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("Gateway Clients");
  expect(app.frame()).toContain("Home / Configure / Gateway");
});

function contentLines(frame: string): string[] {
  return frame.split("\n")
    .map(line => line.replace(/[│┌┐└┘─]/g, "").trim())
    .filter(Boolean);
}

function navigationRow(frame: string, label: string): number {
  return frame.split("\n").findIndex(line => {
    const left = line.split("│")[1]?.trim().replace(/^[▌▶] /, "");
    return left === label;
  });
}

test.each([26, 40])("100-column Configure divider spans the body at %i rows", async (height) => {
  const app = await mount({ initialRoute: "configure", height });
  const lines = app.frame().split("\n");
  const first = lines.findIndex(line => line.includes("Providers (0)"));
  const last = lines.findIndex(line => line.includes("Enter open"));
  const top = lines.findIndex(line => line.includes("┌"));
  expect(top).toBe((height - 20) / 2);
  expect(last).toBe(top + 18);
  const divider = lines[first]!.indexOf("│", lines[first]!.indexOf("Providers (0)"));
  expect(divider).toBeGreaterThan(0);
  for (let row = first; row < last - 1; row++) expect(lines[row]![divider]).toBe("│");
});

test("Home navigation supports keyboard, hover, and click", async () => {
  const app = await mount({ width: 100 });
  await app.press("ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("Gateway Clients");
  await app.press("ESCAPE");
  const gateway = navigationRow(app.frame(), "Gateway");
  const gatewayX = app.frame().split("\n")[gateway]!.indexOf("Gateway");
  await app.moveMouse(gatewayX + 1, gateway);
  await app.press("RETURN");
  expect(app.frame()).toContain("Gateway Clients");
  await app.press("ESCAPE");
  const backup = navigationRow(app.frame(), "Backup");
  const backupX = app.frame().split("\n")[backup]!.indexOf("Backup");
  await app.clickMouse(backupX + 1, backup);
  expect(app.frame()).toContain("ATOM NEO / Backup");
});

test.each([64, 40])("Home falls back to the native single-column list at %i columns", async width => {
  const app = await mount({ width, height: 18 });
  const frame = app.frame();
  expect(frame).toContain("ATOM NEO / Home");
  expect(frame).toContain("▶ Session");
  expect(frame).toContain("Quit");
  expect(frame.includes("Session · Start a chat")).toBe(width === 64);
});

test("terminal title and workspace copy use the safe renderer bridge", async () => {
  const app = await mount();
  const titles: string[] = [];
  const copies: string[] = [];
  app.renderer.setTerminalTitle = (title) => { titles.push(title); };
  app.renderer.isOsc52Supported = () => true;
  app.renderer.copyToClipboardOSC52 = (text) => { copies.push(text); return true; };

  await app.press("RETURN");
  expect(titles).toContain("ATOM NEO · Session · /tmp/atom-menu");

  await app.press("ESCAPE");
  await app.press("c");
  expect(copies).toContain("/tmp/atom-menu");
  expect(app.frame()).toContain("Copied workspace");
});

test.each([64, 40])("Home at %i columns has no internal divider", async (width) => {
  const app = await mount({ width });
  const lines = app.frame().split("\n");
  expect(lines.every(line => (line.match(/│/g)?.length ?? 0) <= 2)).toBe(true);
  expect(app.frame()).not.toContain("Chat with the current agent.");
});

// Layout contract: version is rendered muted by MenuScreen's headerRight;
// frame capture verifies placement and single-line behavior.
test.each([100, 64, 40])("top bar keeps title+version on one line at %i columns", async (width) => {
  const app = await mount({ version: "9.9.9", width });
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  const lines = contentLines(app.frame());
  const title = lines.findIndex(line => line.includes("v9.9.9"));
  expect(title).toBeGreaterThanOrEqual(0);
  expect(lines[title]).toContain("v9.9.9");
  if (width < 80) expect(lines[title]!.indexOf("v9.9.9")).toBeGreaterThan(lines[title]!.indexOf("ATOM NEO"));
  expect(lines[title]!.trimEnd().endsWith("v9.9.9")).toBe(true);
  expect(lines.filter(line => line.includes("v9.9.9"))).toHaveLength(1);
  expect(lines[title + 1]).toContain("workspace:");
  expect(lines.filter(line => line.startsWith("workspace:"))).toHaveLength(1);
  expect(lines[title + 2]?.startsWith("Gateway:")).toBe(true);
  expect(lines.some(line => line.includes("Home / Backup"))).toBe(false);
});

test.each([64, 40])("narrow top bar keeps a long CJK workspace on one line at %i columns", async (width) => {
  const workspace = "/Volumes/Projects/很长的项目目录/atom_neo/更深一层/文件";
  const app = await mount({ version: "1.2.3", width, sandbox: workspace });
  await app.press("RETURN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  const lines = contentLines(app.frame());
  const title = lines.findIndex(line => line.includes("ATOM NEO"));
  expect(lines[title]!.trimEnd().endsWith("v1.2.3")).toBe(true);
  expect(lines.filter(line => line.includes("v1.2.3"))).toHaveLength(1);
  expect(lines[title + 1]).toContain("workspace:");
  expect(lines.some(line => line.includes("Home / Session"))).toBe(false);
  const workspaceLines = lines.filter(line => line.startsWith("workspace:"));
  expect(workspaceLines).toHaveLength(1);
  expect(stringWidth(workspaceLines[0]!)).toBeLessThanOrEqual(menuContentWidth(width));
  expect(lines[title + 1]).toBe(workspaceLines[0]!);
  const statusLines = lines.filter(line => line.startsWith("Gateway:"));
  expect(statusLines).toHaveLength(1);
  expect(lines[title + 2]).toBe(statusLines[0]!);
  expect(stringWidth(statusLines[0]!)).toBeLessThanOrEqual(menuContentWidth(width));
});

test("40-column Core Server title has no breadcrumb and keeps workspace/status adjacent", async () => {
  const app = await mount({ version: "9.9.9", width: 40 });
  await app.press("RETURN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  const lines = contentLines(app.frame());
  const title = lines.findIndex(line => line.includes("ATOM NEO"));
  expect(lines.some(line => line.includes("Home / Session"))).toBe(false);
  expect(lines[title + 1]).toContain("workspace:");
  expect(lines.filter(line => line.startsWith("workspace:"))).toHaveLength(1);
  expect(lines[title + 2]?.startsWith("Gateway:")).toBe(true);
  expect(lines.filter(line => line.startsWith("Gateway:"))).toHaveLength(1);
});

test("40-column deep breadcrumb truncates and is followed directly by workspace and status", async () => {
  const breadcrumb = "Home / Configure / Advanced / Providers & Models";
  const view = await mountNode(
    <MenuChromeProvider version="1.2.3" breadcrumb={breadcrumb}>
      <MenuScreen
        title="Advanced"
        workspace="/tmp/atom"
        gateway="offline"
        core="online"
        items={[{ key: "back", label: "‹ Back" }]}
        onSelect={() => {}}
        onBack={() => {}}
        hint="Esc back"
      />
    </MenuChromeProvider>,
  );
  const lines = contentLines(view.frame());
  const title = lines.findIndex(line => line.includes("ATOM NEO / Advanced"));
  const crumb = lines[title + 1]!;
  expect(crumb.startsWith("Home / Configure / Advanced")).toBe(true);
  expect(crumb.endsWith("…")).toBe(true);
  expect(crumb).not.toBe(breadcrumb);
  expect(lines.filter(line => line.includes("Home / Configure / Advanced"))).toHaveLength(1);
  expect(lines[title + 2]?.startsWith("workspace:")).toBe(true);
  expect(lines.filter(line => line.startsWith("workspace:"))).toHaveLength(1);
  expect(lines[title + 3]?.startsWith("Gateway:")).toBe(true);
  expect(lines.filter(line => line.startsWith("Gateway:"))).toHaveLength(1);
});

test("40-column header truncates a long title but keeps the version intact", async () => {
  const app = await mount({ version: "9.9.9", width: 40 });
  await app.press("RETURN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  const lines = contentLines(app.frame());
  const title = lines.findIndex(line => line.includes("ATOM NEO"));
  expect(lines[title]).toContain("ATOM NEO / Core Server");
  expect(lines[title]).toContain("v9.9.9");
  expect(lines[title]!.indexOf("v9.9.9")).toBeGreaterThan(lines[title]!.indexOf("ATOM NEO"));
  expect(lines[title]!.trimEnd().endsWith("v9.9.9")).toBe(true);
  expect(lines[title + 1]).toContain("workspace:");
  expect(lines.some(line => line.includes("Home / Session"))).toBe(false);
  expect(lines.filter(line => line.startsWith("workspace:"))).toHaveLength(1);
});

test("failed launch feedback is shown on the home screen", async () => {
  const app = await mount({ initialError: "Launch failed: EADDRINUSE" });
  expect(app.frame()).toContain("Launch failed: EADDRINUSE");
});

test.each(["home", "gateway"] as const)("Gateway clients entered from %s show where to edit the port", async initialRoute => {
  const app = await mount({ initialRoute });
  if (initialRoute === "home") await app.press("ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("Gateway Clients");
  expect(app.frame()).toContain("Configured port: 3000");
  expect(app.frame()).toContain("Edit in Configure › Gateway.");
  expect(app.frame()).not.toContain("Gateway port");
});

async function openGatewayPort(app: Awaited<ReturnType<typeof mount>>) {
  await openConfigureItem(app, "Gateway");
  expect(app.frame()).toContain("Gateway port");
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await app.press(...clearInputKeys("3000"));
}

test.each([[100, 32], [40, 18]])("Configure is the only port editor and waits for Save at %ix%i", async (width, height) => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-port-draft-"));
  tempDirs.push(sandbox);
  const path = join(sandbox, "config.json");
  const original = JSON.stringify({ gateway: { port: 3000, clients: [], custom: "keep" } });
  writeFileSync(path, original);
  const app = await mount({ sandbox, initialRoute: "configure", width, height });
  await openGatewayPort(app);
  expect(app.frame()).toContain("Current port: 3000");
  expect(app.frame()).toContain("Apply");
  await app.type("65536");
  await app.press("RETURN");
  expect(app.frame()).toContain("Port must be an integer");
  await app.press(...clearInputKeys("65536"));
  await app.type("4321");
  await app.press("TAB", "RETURN");
  expect(readFileSync(path, "utf8")).toBe(original);
  await openConfigureItem(app, "Save");
  expect(app.frame()).toContain("Review changes before writing.");
  await app.press("END");
  expect(app.frame()).toContain("gateway.port: 4321");
  await app.press("RETURN");
  expect(JSON.parse(readFileSync(path, "utf8")).gateway).toEqual({ port: 4321, clients: [], custom: "keep" });
});

test("Configure keeps a malformed file intact when saving a port draft", async () => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-port-corrupt-"));
  tempDirs.push(sandbox);
  const path = join(sandbox, "config.json");
  writeFileSync(path, "{not-json");
  const app = await mount({ sandbox, initialRoute: "configure" });
  await openGatewayPort(app);
  await app.type("4321");
  await app.press("RETURN");
  await openConfigureItem(app, "Save");
  expect(app.frame()).toContain("Invalid config.json");
  expect(readFileSync(path, "utf8")).toBe("{not-json");
});

test("Save stays on Configure and shows Saved", async () => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-theme-"));
  tempDirs.push(sandbox);
  const app = await mount({
    sandbox,
    initialRoute: "configure",
    actions: actions({ refreshSettings: () => ({ theme: "nord", gatewayPort: 3000 }) }),
  });
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("Theme");
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("ATOM NEO / Configure");
  expect(app.frame()).toContain("Current: nord");
  await app.press("ESCAPE");
  expect(app.frame()).toContain("ATOM NEO / Configure");
  expect(app.frame()).toContain("Current: nord");
  await openConfigureItem(app, "Save");
  expect(app.frame()).toContain("Review changes before writing.");
  expect(app.frame()).not.toContain("SAVE & EXIT");
  expect(app.frame()).not.toContain("SAVE & EXIT");
  await app.press("RETURN");
  expect(app.frame()).toContain("ATOM NEO / Configure");
  expect(app.frame()).toContain("Saved");

  await app.press("ESCAPE");
  expect(app.frame()).toContain("workspace:");
  expect(app.frame()).not.toContain("DISCARD CHANGES");
  expect(app.frame()).not.toContain("QUIT WITHOUT SAVING");
});

test("Save diff Cancel returns to Configure without writing", async () => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-diff-cancel-"));
  tempDirs.push(sandbox);
  writeFileSync(join(sandbox, "config.json"), JSON.stringify({ version: 2, tui: { theme: "edex" } }));
  const app = await mount({ sandbox, initialRoute: "configure" });

  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await app.press("ESCAPE");
  await openConfigureItem(app, "Save");
  expect(app.frame()).toContain("Review changes before writing.");
  await app.press("ESCAPE");

  expect(app.frame()).toContain("ATOM NEO / Configure");
  expect(app.frame()).not.toContain("Review changes before writing.");
  expect(JSON.parse(readFileSync(join(sandbox, "config.json"), "utf8")).tui.theme).toBe("edex");
});

test("Save writes the preview snapshot instead of re-reading external changes", async () => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-diff-snapshot-"));
  tempDirs.push(sandbox);
  writeFileSync(join(sandbox, "config.json"), JSON.stringify({ version: 2, tui: { theme: "edex" } }));
  const app = await mount({ sandbox, initialRoute: "configure" });

  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await app.press("ARROW_DOWN", "RETURN");
  await app.press("ESCAPE");
  await openConfigureItem(app, "Save");
  expect(app.frame()).toContain("Review changes before writing.");

  writeFileSync(join(sandbox, "config.json"), JSON.stringify({
    version: 2,
    tui: { theme: "dracula" },
    external: "changed-after-preview",
  }));
  await app.press("RETURN");

  const saved = JSON.parse(readFileSync(join(sandbox, "config.json"), "utf8"));
  expect(saved.tui.theme).toBe("nord");
  expect(saved.external).toBeUndefined();
  expect(app.frame()).toContain("Saved");
});

test("Save diff suspends the underlying Configure selection", async () => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-diff-suspend-"));
  tempDirs.push(sandbox);
  writeFileSync(join(sandbox, "config.json"), JSON.stringify({ version: 2, tui: { theme: "edex" } }));
  const app = await mount({ sandbox, initialRoute: "configure" });

  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await app.press("ARROW_DOWN", "RETURN");
  await app.press("ESCAPE");
  await openConfigureItem(app, "Save");
  expect(app.frame()).toContain("Review changes before writing.");
  await app.press("w");
  expect(app.frame()).not.toContain("ATOM NEO · Workspace");

  await app.press("ARROW_DOWN");
  await app.press("ESCAPE");
  expect(app.frame()).toContain("ATOM NEO / Configure");
  expect(app.frame()).toContain("▶ Save");

  await app.press("RETURN");
  expect(app.frame()).toContain("Review changes before writing.");
  await app.press("RETURN");
  expect(app.frame()).toContain("Saved");
});

test("Save without visible changes writes directly", async () => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-diff-clean-"));
  tempDirs.push(sandbox);
  writeFileSync(join(sandbox, "config.json"), JSON.stringify({
    version: 2,
    tui: { theme: "edex" },
    providerProfiles: DEFAULT_PROFILES,
    gateway: { port: 3000 },
  }));
  const app = await mount({ sandbox, initialRoute: "configure" });

  await openConfigureItem(app, "Save");
  expect(app.frame()).not.toContain("Review changes before writing.");
  expect(app.frame()).toContain("Saved");
});

test("Configure W prompt preserves unsaved wizard state", async () => {
  const sandbox = mkdtempSync(join(tmpdir(), "atom-menu-workspace-"));
  tempDirs.push(sandbox);
  const app = await mount({ sandbox, initialRoute: "configure" });
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("Current: nord");
  await app.press("ESCAPE");
  expect(app.frame()).toContain("Current: nord");
  await app.pressShift("w");
  expect(app.frame()).toContain("ATOM NEO · Workspace");
  await app.press("ESCAPE");
  expect(app.frame()).toContain("ATOM NEO / Configure");
  expect(app.frame()).toContain("Current: nord");
});

test("Configure W invalid path stays in the prompt", async () => {
  const { a, b } = workspaceSandboxes("github-dark", "nord");
  const app = await mount({
    sandbox: a,
    initialRoute: "configure",
    actions: workspaceActions(a, b, "github-dark", "nord", {
      validateWorkspace: (path) => path === "/missing" ? "Workspace does not exist" : undefined,
    }),
  });
  await app.pressShift("w");
  await app.press(...clearInputKeys(a));
  await app.type("/missing");
  await app.press("RETURN");
  expect(app.frame()).toContain("Workspace does not exist");
  expect(app.frame()).toContain("ATOM NEO · Workspace");
});

function workspaceSandboxes(themeA: string, themeB: string) {
  const a = mkdtempSync(join(tmpdir(), "atom-menu-workspace-a-"));
  const b = mkdtempSync(join(tmpdir(), "atom-menu-workspace-b-"));
  tempDirs.push(a, b);
  writeFileSync(join(a, "config.json"), JSON.stringify({ version: 2, tui: { theme: themeA } }));
  writeFileSync(join(b, "config.json"), JSON.stringify({ version: 2, tui: { theme: themeB } }));
  return { a, b };
}

function workspaceActions(a: string, b: string, themeA: string, themeB: string, overrides: Partial<MenuActions> = {}) {
  let current = a;
  const theme = () => current === b ? themeB : themeA;
  return actions({
    theme: themeA,
    normalizeWorkspace: (path) => path,
    setWorkspace: (path) => { current = path; return path; },
    refreshSettings: () => ({ theme: theme(), gatewayPort: 3000 }),
    ...overrides,
  });
}

function clearInputKeys(value: string): string[] {
  return ["END", ...Array.from({ length: value.length }, () => "BACKSPACE")];
}

test("switching workspace discards unsaved state and reloads the new sandbox", async () => {
  const { a, b } = workspaceSandboxes("github-dark", "nord");
  const app = await mount({ sandbox: a, initialRoute: "configure", actions: workspaceActions(a, b, "github-dark", "nord") });

  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await app.press("ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("Current: dracula");
  await app.press("ESCAPE");
  expect(app.frame()).toContain("Current: dracula");
  await app.press("w");
  await app.press(...clearInputKeys(a));
  await app.type(b);
  await app.press("RETURN");
  expect(app.frame()).toContain("Switch workspace?");
  await app.press("RETURN");
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN");
  expect(app.frame()).toContain("Current: nord");

  await openConfigureItem(app, "Save");
  expect(app.frame()).toContain("Review changes before writing.");
  await app.press("RETURN");
  expect(app.frame()).toContain("Saved");
  expect(JSON.parse(readFileSync(join(b, "config.json"), "utf8")).tui.theme).toBe("nord");
  expect(JSON.parse(readFileSync(join(a, "config.json"), "utf8")).tui.theme).toBe("github-dark");
});

test("entering the same workspace closes the prompt without reloading state", async () => {
  const { a, b } = workspaceSandboxes("github-dark", "nord");
  const app = await mount({ sandbox: a, initialRoute: "configure", actions: workspaceActions(a, b, "github-dark", "nord") });
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await app.press("ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("Current: dracula");
  await app.press("ESCAPE");
  expect(app.frame()).toContain("Current: dracula");
  await app.press("w");
  await app.press(...clearInputKeys(a));
  await app.type(a);
  await app.press("RETURN");
  expect(app.frame()).not.toContain("Switch workspace?");
  expect(app.frame()).toContain("Current: dracula");
  expect(app.frame()).toContain(a);
});

test("cancelling a workspace switch keeps the old workspace and unsaved state", async () => {
  const { a, b } = workspaceSandboxes("github-dark", "nord");
  const app = await mount({ sandbox: a, initialRoute: "configure", actions: workspaceActions(a, b, "github-dark", "nord") });

  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await app.press("ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("Current: dracula");
  await app.press("ESCAPE");
  expect(app.frame()).toContain("Current: dracula");
  await app.press("w");
  await app.press(...clearInputKeys(a));
  await app.type(b);
  await app.press("RETURN");
  expect(app.frame()).toContain("Switch workspace?");
  await app.press("ESCAPE");
  expect(app.frame()).toContain("Current: dracula");
  expect(app.frame()).toContain(a);
});

test("100-column Configure renders left navigation and right preview across the divider", async () => {
  const app = await mount({ initialRoute: "configure" });
  const line = app.frame().split("\n").find(value => value.includes("Providers (0)") && value.includes("Providers"));
  expect(line).toBeDefined();
  const label = line!.indexOf("Providers (0)");
  const divider = line!.indexOf("│", label);
  expect(label).toBeLessThan(divider);
  expect(divider).toBeLessThan(line!.indexOf("Providers", divider));
});

test.each([64, 40])("Configure long labels and details never wrap at %i columns", async (width) => {
  const workspace = "/Volumes/Projects/atom_neo/very/long/workspace/path/DO-NOT-WRAP";
  const app = await mount({ initialRoute: "configure", width, sandbox: workspace });
  const lines = contentLines(app.frame());
  expect(lines.filter(line => line.includes("Gateway ›"))).toHaveLength(1);
  if (width >= 64) expect(lines.some(line => line.includes("Gateway › · Port 3000"))).toBe(true);
  expect(lines.some(line => line.trim() === "3000)" || line.trim() === "management")).toBe(false);
  expect(lines.filter(line => line.startsWith("workspace:"))).toHaveLength(1);
});

test.each([100, 64, 40])("Configure Back/Esc returns Home without confirmation at %i columns", async (width) => {
  const app = await mount({ initialRoute: "configure", width });
  await app.press("ESCAPE");
  const frame = app.frame();
  expect(frame).toContain("workspace:");
  expect(frame).not.toContain("QUIT WITHOUT SAVING");
  expect(frame).not.toContain("DISCARD CHANGES");
});

test.each([100, 64, 40])("Configure dirty Back shows discard and Cancel preserves at %i columns", async (width) => {
  const app = await mount({ initialRoute: "configure", width });

  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  await app.press("ARROW_DOWN", "RETURN");
  await app.press("ESCAPE");
  expect(app.frame()).toContain("▶ Theme");

  await app.press("ESCAPE");
  const frame = app.frame();
  expect(frame).toContain("ATOM NEO · DISCARD CHANGES?");
  expect(frame).toContain("Leave Configure");
  expect(frame).not.toContain("QUIT WITHOUT SAVING");

  await app.press("ESCAPE");
  expect(app.frame()).toContain("ATOM NEO / Configure");
  expect(app.frame()).toContain("▶ Theme");

  await app.press("ESCAPE");
  await app.press("ARROW_RIGHT", "RETURN");
  expect(app.frame()).toContain("workspace:");
  expect(app.frame()).not.toContain("ATOM NEO / Configure");
  expect(app.frame()).not.toContain("DISCARD CHANGES?");
});

test("backup home exposes Export before Import", async () => {
  const app = await mount();
  await app.press("ARROW_DOWN", "ARROW_DOWN", "ARROW_DOWN", "RETURN");
  expect(app.frame()).toContain("ATOM NEO / Backup");
  expect(app.frame().indexOf("Export")).toBeLessThan(app.frame().indexOf("Import"));
});

test("escape on home opens quit confirmation", async () => {
  const app = await mount();
  await app.press("ESCAPE");
  expect(app.frame()).toContain("Quit Atom Neo");
  expect(app.frame()).toContain("Cancel");
  expect(app.frame()).toContain("Quit");
});
