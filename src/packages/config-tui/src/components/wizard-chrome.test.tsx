import { afterEach, expect, test } from "bun:test";
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer } from "@opentui/core/testing";
import { ThemeProvider } from "@atom-neo/tui-kit";
import { MenuChromeProvider, MenuConfirm } from "../menu/menu-frame";
import { initialState } from "../wizard-logic";
import { ConfirmModal } from "./ConfirmModal";
import { ApiKeyModal } from "./ApiKeyModal";
import { ModelsModal } from "./ModelsModal";
import { ProjectModal } from "./ProjectModal";
import { GatewayInstanceForm } from "./GatewayInstanceForm";
import { WizardQuitConfirm } from "../wizard/wizard-overlays";

const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => { while (cleanup.length > 0) await cleanup.pop()!(); });

async function mountModal(element: ReactNode, options: { width?: number; withChrome?: boolean; version?: string } = {}) {
  const reactEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = reactEnvironment.IS_REACT_ACT_ENVIRONMENT;
  reactEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  const setup = await createTestRenderer({ width: options.width ?? 110, height: 32 });
  const root = createRoot(setup.renderer);
  const content = options.withChrome === false
    ? element
    : <MenuChromeProvider version={options.version ?? "9.9.9"}>{element}</MenuChromeProvider>;
  await act(async () => root.render(<ThemeProvider theme="edex">{content}</ThemeProvider>));
  for (let index = 0; index < 4; index++) {
    await act(async () => { await Bun.sleep(10); });
    await setup.renderOnce();
  }
  cleanup.push(async () => {
    await act(async () => root.unmount());
    setup.renderer.destroy();
    reactEnvironment.IS_REACT_ACT_ENVIRONMENT = previous;
  });
  return setup.captureCharFrame();
}

function assertChrome(frame: string, width: number) {
  const lines = frame.split("\n");
  const title = lines.find(line => line.includes("ATOM NEO"));
  expect(title).toContain("v9.9.9");
  const border = lines.find(line => line.includes("┌"));
  expect(border?.trim().length).toBe(width);
}

test("ConfirmModal uses unified title, version and width", async () => {
  const config = await mountModal(
    <ConfirmModal state={initialState("config")} onSave={() => {}} onBack={() => {}} />,
  );
  expect(config).toContain("ATOM NEO · SAVE");
  expect(config).not.toContain("SAVE & EXIT");
  assertChrome(config, 64);

  const firstRun = await mountModal(
    <ConfirmModal state={initialState("first-run")} onSave={() => {}} onBack={() => {}} />,
  );
  expect(firstRun).toContain("ATOM NEO · SAVE & EXIT");
  expect(firstRun).toContain("Save & Exit");
});

test("WizardQuitConfirm distinguishes config discard from first-run quit", async () => {
  const config = await mountModal(
    <WizardQuitConfirm open mode="config" onQuit={() => {}} onCancel={() => {}} />,
  );
  expect(config).toContain("ATOM NEO · DISCARD CHANGES?");
  expect(config).toContain("Leave Configure without saving?");
  expect(config).toContain("Discard");
  expect(config).not.toContain("UNSAVED");
  expect(config).not.toContain("QUIT WITHOUT SAVING?");

  const firstRun = await mountModal(
    <WizardQuitConfirm open onQuit={() => {}} onCancel={() => {}} />,
  );
  expect(firstRun).toContain("ATOM NEO · QUIT WITHOUT SAVING?");
  expect(firstRun).toContain("All unsaved changes will be discarded.");
  expect(firstRun).toContain("Quit");
  expect(firstRun).not.toContain("DISCARD CHANGES");
});

test("ApiKeyModal uses unified title, version and width", async () => {
  const frame = await mountModal(
    <ApiKeyModal provider="deepseek" apiKey="" apiKeyEnv="DEEPSEEK_API_KEY"
      showEnv={false} showBaseUrl={false} onSubmit={() => {}} onCancel={() => {}} />,
  );
  expect(frame).toContain("ATOM NEO · API KEY — DEEPSEEK");
  assertChrome(frame, 60);
});

test("ModelsModal uses unified title, version and width", async () => {
  const frame = await mountModal(
    <ModelsModal provider="deepseek" models={["deepseek-v4-flash"]} thinking="disabled"
      allowJev={false} onSubmit={() => true} onCancel={() => {}} />,
  );
  expect(frame).toContain("ATOM NEO · MODELS — DEEPSEEK");
  assertChrome(frame, 56);
});

test("ProjectModal uses unified title, version and width", async () => {
  const frame = await mountModal(
    <ProjectModal value="" onSubmit={() => {}} onBack={() => {}} />,
  );
  expect(frame).toContain("ATOM NEO · PROJECT INFORMATION");
  expect(frame).toContain("AGENTS.md preview");
  assertChrome(frame, 64);
});

test("first-run without MenuChromeProvider renders no version suffix", async () => {
  const frame = await mountModal(
    <ProjectModal value="" onSubmit={() => {}} onBack={() => {}} />,
    { withChrome: false },
  );
  expect(frame).toContain("ATOM NEO · PROJECT INFORMATION");
  expect(frame).not.toContain("v9.9.9");
});

function assertNarrowHeader(frame: string, expectedTitle: string, expectedVersion = "v9.9.9") {
  const lines = frame.split("\n");
  const titleLine = lines.find(line => line.includes(expectedTitle));
  expect(titleLine).toBeDefined();
  expect(titleLine!.trimEnd().replace(/[│]/g, "").trimEnd().endsWith(expectedVersion)).toBe(true);
  const version = titleLine!.indexOf(expectedVersion);
  expect(version).toBeGreaterThan(titleLine!.indexOf(expectedTitle));
  expect(titleLine![version - 1]).toBe(" ");
}

test.each([40, 48])("Confirm keeps title and version single-line at %i columns", async (width) => {
  const confirm = await mountModal(
    <ConfirmModal state={initialState("config")} onSave={() => {}} onBack={() => {}} />,
    { width },
  );
  assertNarrowHeader(confirm, "SAVE");
});

test.each([40, 48])("WizardQuitConfirm uses real version at %i columns", async (width) => {
  const realVersion = "1.25.0";
  const config = await mountModal(
    <WizardQuitConfirm open mode="config" onQuit={() => {}} onCancel={() => {}} />,
    { width, version: realVersion },
  );
  expect(config).toContain("ATOM NEO · DISCARD CHANGES?");
  expect(config).not.toContain("...");
  if (width < 48) {
    expect(config).not.toContain(`v${realVersion}`);
  } else {
    assertNarrowHeader(config, "ATOM NEO · DISCARD CHANGES?", `v${realVersion}`);
  }

  const quit = await mountModal(
    <WizardQuitConfirm open onQuit={() => {}} onCancel={() => {}} />,
    { width, version: realVersion },
  );
  expect(quit).toContain("ATOM NEO");
  assertNarrowHeader(quit, "ATOM NEO", `v${realVersion}`);
  if (width < 48) {
    expect(quit).toContain("...");
    expect(quit).toContain("SAVING?");
  } else {
    expect(quit).toContain("ATOM NEO · QUIT WITHOUT SAVING?");
    expect(quit).not.toContain("...");
  }
});

test("MenuConfirm keeps the full short hint at 40 columns", async () => {
  const frame = await mountModal(
    <MenuConfirm title="Delete" message="Delete session?" confirmLabel="Delete" onConfirm={() => {}} onCancel={() => {}} />,
    { width: 40 },
  );
  assertNarrowHeader(frame, "Delete");
  const hint = frame.split("\n").find(line => line.includes("Tab/"));
  const clean = hint?.replace(/[│]/g, "").trim() ?? "";
  expect(clean).toContain("Enter");
  expect(clean.endsWith("Esc")).toBe(true);
});

test("GatewayInstanceForm uses unified title, version and width", async () => {
  const frame = await mountModal(
    <GatewayInstanceForm
      fields={{ name: { label: "Name", type: "string" } }}
      mode="create"
      onSubmit={() => {}}
      onCancel={() => {}}
    />,
  );
  expect(frame).toContain("ATOM NEO · INSTANCE CONFIG");
  assertChrome(frame, 64);
});
