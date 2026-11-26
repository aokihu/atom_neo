import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { act } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer } from "@opentui/core/testing";
import { ThemeProvider } from "@atom-neo/tui-kit";
import { MenuChromeProvider } from "./menu-frame";
import { WorkspacePicker, buildWorkspaceSuggestions, fzfExitResult, resolveWorkspacePath } from "./workspace-picker";
import type { WorkspaceBrowseResult } from "./workspace-picker";

const cleanup: Array<() => Promise<void>> = [];
const tempDirs: string[] = [];

afterEach(async () => {
  while (cleanup.length > 0) await cleanup.pop()!();
  while (tempDirs.length > 0) rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function sandbox(): string {
  const root = mkdtempSync(join(tmpdir(), "atom-workspace-picker-"));
  tempDirs.push(root);
  mkdirSync(join(root, "alpha"));
  mkdirSync(join(root, "beta"));
  writeFileSync(join(root, "file.txt"), "x");
  return root;
}

function validate(path: string): string | undefined {
  if (!existsSync(path)) return "Workspace does not exist";
  if (!statSync(path).isDirectory()) return "Workspace is not a directory";
  return undefined;
}

async function mountPicker(options: {
  current: string;
  fzfPath?: string | null;
  browse?: (root: string) => Promise<WorkspaceBrowseResult>;
  onSubmit?: (path: string) => void;
  onCancel?: () => void;
  width?: number;
  height?: number;
  chrome?: { version?: string; breadcrumb?: string };
}) {
  const reactEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  reactEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  const setup = await createTestRenderer({ width: options.width ?? 100, height: options.height ?? 30 });
  const root = createRoot(setup.renderer);
  const submitted: string[] = [];
  let cancelled = 0;
  await act(async () => root.render(
    <ThemeProvider theme="edex">
      <MenuChromeProvider version={options.chrome?.version} breadcrumb={options.chrome?.breadcrumb}>
        <WorkspacePicker
          current={options.current}
          validateWorkspace={validate}
          fzfPath={options.fzfPath}
          browse={options.browse}
          onSubmit={(path) => {
            submitted.push(path);
            options.onSubmit?.(path);
          }}
          onCancel={() => {
            cancelled += 1;
            options.onCancel?.();
          }}
        />
      </MenuChromeProvider>
    </ThemeProvider>,
  ));
  const settle = async () => {
    for (let index = 0; index < 5; index++) {
      await act(async () => { await Bun.sleep(5); });
      await setup.renderOnce();
    }
  };
  await settle();
  cleanup.push(async () => {
    await act(async () => root.unmount());
    setup.renderer.destroy();
    reactEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  });

  const press = async (key: string, modifiers?: { ctrl?: boolean; shift?: boolean }) => {
    await act(async () => setup.mockInput.pressKey(key, modifiers));
    await setup.renderOnce();
    await settle();
  };
  const type = async (text: string) => {
    await act(async () => setup.mockInput.pasteBracketedText(text));
    await setup.renderOnce();
    await settle();
  };
  const clear = async (text: string) => {
    await act(async () => {
      setup.mockInput.pressKey("END");
      for (let index = 0; index < text.length; index++) setup.mockInput.pressKey("BACKSPACE");
    });
    await setup.renderOnce();
    await settle();
  };

  return {
    press,
    type,
    clear,
    frame: setup.captureCharFrame,
    submitted,
    cancelled: () => cancelled,
  };
}

function selectedLine(frame: string): string {
  return frame.split("\n").find(line => line.includes("▸")) ?? "";
}

function footerLine(frame: string): string {
  return frame.split("\n").find(line =>
    line.includes("fzf not insta")
    || line.includes("Ctrl+F browse")
    || line.includes("no fzf · type a path")
    || line.includes("Ctrl+F fzf")
  ) ?? "";
}

function hintLine(frame: string): string {
  return frame.split("\n").find(line => line.includes("↑/↓ select") || line.includes("↑↓") || line.includes("Tab complete")) ?? "";
}

function bottomBorderLine(frame: string): string {
  return [...frame.split("\n")].reverse().find(line => line.includes("└")) ?? "";
}

describe("WorkspacePicker", () => {
  test("lists current, parent, home and direct child directories", () => {
    const root = sandbox();
    const suggestions = buildWorkspaceSuggestions(root, root, false);
    const paths = suggestions.map(suggestion => suggestion.path);
    expect(paths).toContain(root);
    expect(paths).toContain(dirname(root));
    expect(paths).toContain(homedir());
    expect(paths).toContain(join(root, "alpha"));
    expect(paths).toContain(join(root, "beta"));
    expect(paths).not.toContain(join(root, "file.txt"));
    expect(suggestions.some(suggestion => suggestion.kind === "fzf")).toBe(false);
  });

  test("filters child suggestions, Tab completes and Enter submits", async () => {
    const root = sandbox();
    const picker = await mountPicker({ current: root, fzfPath: null });
    await picker.clear(root);
    await picker.type(`${root}/al`);

    const frame = picker.frame();
    expect(frame).toContain("/alp");
    expect(frame).not.toContain("/bet");

    await picker.press("TAB");
    expect(picker.frame()).toContain("/alp");
    await picker.press("RETURN");
    expect(picker.submitted).toEqual([join(root, "alpha")]);
  });

  test("arrow down after filtering selects the first matching child", async () => {
    const root = sandbox();
    const picker = await mountPicker({ current: root, fzfPath: null });
    await picker.clear(root);
    await picker.type(`${root}/al`);
    await picker.press("ARROW_DOWN");
    await picker.press("RETURN");
    expect(picker.submitted).toEqual([join(root, "alpha")]);
  });

  test("arrow selection and Enter choose a suggestion; Esc cancels", async () => {
    const root = sandbox();
    const picker = await mountPicker({ current: root, fzfPath: null });

    await picker.press("ARROW_DOWN");
    await picker.press("RETURN");
    expect(picker.submitted).toEqual([dirname(root)]);

    const cancelled = await mountPicker({ current: root, fzfPath: null });
    await cancelled.press("ESCAPE");
    expect(cancelled.cancelled()).toBe(1);
    expect(cancelled.submitted).toEqual([]);
  });

  test("fzfPath null hides fzf and keeps the manual fallback hint", async () => {
    const root = sandbox();
    const picker = await mountPicker({ current: root, fzfPath: null });
    const frame = picker.frame();
    expect(frame).not.toContain("Browse with fzf");
    expect(frame).toContain("fzf not installed · type a path or choose a suggestion");

    await picker.clear(root);
    await picker.type(join(root, "alpha"));
    await picker.press("RETURN");
    expect(picker.submitted).toEqual([join(root, "alpha")]);
  });

  test("injected browse handles Ctrl+F, cancel and errors without spawning fzf", async () => {
    const root = sandbox();
    const picked = await mountPicker({
      current: root,
      fzfPath: null,
      browse: async () => ({ status: "selected", path: join(root, "beta") }),
    });
    expect(picked.frame()).toContain("Browse with fzf…");
    await picked.press("f", { ctrl: true });
    expect(picked.submitted).toEqual([join(root, "beta")]);

    const cancelled = await mountPicker({
      current: root,
      fzfPath: null,
      browse: async () => ({ status: "cancelled" }),
    });
    await cancelled.press("f", { ctrl: true });
    expect(cancelled.submitted).toEqual([]);
    expect(cancelled.cancelled()).toBe(0);
    expect(cancelled.frame()).toContain("Workspace path");

    const failed = await mountPicker({
      current: root,
      fzfPath: null,
      browse: async () => ({ status: "error", message: "fzf exited with code 2: boom" }),
    });
    await failed.press("f", { ctrl: true });
    expect(failed.submitted).toEqual([]);
    expect(failed.frame()).toContain("fzf exited with code 2");
  });

  test("Tab with no matching child leaves the typed input intact", async () => {
    const root = sandbox();
    const picker = await mountPicker({ current: root, fzfPath: null });
    await picker.clear(root);
    await picker.type("/definitely-missing");
    await picker.press("TAB");
    expect(picker.frame()).toContain("/definitely-missing");
    await picker.press("RETURN");
    expect(picker.frame()).toContain("Workspace does not exist");
    expect(picker.submitted).toEqual([]);
  });

  test("empty input reports that a workspace path is required", async () => {
    const root = sandbox();
    const picker = await mountPicker({ current: root, fzfPath: null });
    await picker.clear(root);
    await picker.press("RETURN");
    expect(picker.frame()).toContain("Workspace path is required");
    expect(picker.submitted).toEqual([]);
  });

  test("keeps the selected item visible when moving through 12 children", async () => {
    const root = mkdtempSync(join("/tmp", "atom-picker-window-"));
    tempDirs.push(root);
    for (let index = 0; index < 12; index++) mkdirSync(join(root, `d${String(index).padStart(2, "0")}`));
    const picker = await mountPicker({ current: root, fzfPath: null, width: 100, height: 40 });
    for (let index = 0; index < 14; index++) await picker.press("ARROW_DOWN");
    const line = selectedLine(picker.frame());
    expect(line).toContain("▸");
    expect(line).toContain("d11");
    await picker.press("RETURN");
    expect(picker.submitted).toEqual([join(root, "d11")]);
  });

  test("40×26 keeps d10/d11 distinguishable in the scrolled window", async () => {
    const root = mkdtempSync(join("/tmp", "atom-picker-narrow-"));
    tempDirs.push(root);
    for (let index = 0; index < 12; index++) mkdirSync(join(root, `d${String(index).padStart(2, "0")}`));
    const picker = await mountPicker({ current: root, fzfPath: null, width: 40, height: 26 });
    const initial = picker.frame();
    expect(initial).toContain("current");
    expect(initial).toContain("../tmp");
    expect(initial).toContain("~");
    for (let index = 0; index < 14; index++) await picker.press("ARROW_DOWN");
    const frame = picker.frame();
    const selected = selectedLine(frame);
    expect(selected).toContain("▸");
    expect(selected).toContain("d11");
    expect(frame.split("\n").some(line => line.includes("d10/"))).toBe(true);
    expect(frame.split("\n").some(line => line.includes("d11/"))).toBe(true);
    await picker.press("RETURN");
    expect(picker.submitted).toEqual([join(root, "d11")]);
  });

  test("keeps the fzf row visible at the end of 12 children", async () => {
    const root = mkdtempSync(join("/tmp", "atom-picker-fzf-"));
    tempDirs.push(root);
    for (let index = 0; index < 12; index++) mkdirSync(join(root, `d${String(index).padStart(2, "0")}`));
    const roots: string[] = [];
    const picker = await mountPicker({
      current: root,
      fzfPath: null,
      browse: async (browseRoot) => {
        roots.push(browseRoot);
        return { status: "cancelled" };
      },
      width: 100,
      height: 40,
    });
    for (let index = 0; index < 15; index++) await picker.press("ARROW_DOWN");
    expect(picker.frame()).toContain("Browse with fzf…");
    await picker.press("RETURN");
    expect(roots).toHaveLength(1);
    expect(picker.submitted).toEqual([]);
  });

  test.each([{ width: 40, height: 26 }, { width: 100, height: 26 }, { width: 100, height: 40 }])(
    "layout keeps footer, hint and border at $width×$height",
    async ({ width, height }) => {
      const root = mkdtempSync(join("/tmp", "atom-picker-layout-"));
      tempDirs.push(root);
      for (let index = 0; index < 4; index++) mkdirSync(join(root, `dir-${index}`));
      const picker = await mountPicker({
        current: root,
        fzfPath: null,
        width,
        height,
        chrome: { version: "9.9.9", breadcrumb: "Home / Configure / Gateway" },
      });
      const frame = picker.frame();
      expect(frame).toContain("v9.9.9");
      expect(frame).toContain("Home / Configure / Gateway");
      const footer = footerLine(frame).replace(/[│]/g, "").trim();
      if (width < 60) {
        expect(footer).toBe("no fzf · type a path");
        const hint = hintLine(frame).replace(/[│]/g, "").trim();
        expect(hint).toBe("↑↓ · Tab · Enter · Esc");
        expect(hint).not.toContain("…");
      } else {
        expect(footer).toContain("fzf not insta");
        expect(frame).toContain("↑/↓ select");
      }
      expect(footer).not.toContain(root);
      expect(footer).not.toContain("dir-0");
      const bottom = bottomBorderLine(frame);
      expect(bottom).toContain("└");
      expect(bottom).toContain("┘");
    },
  );

  test("40-column fzf footer uses the short Ctrl+F copy", async () => {
    const root = sandbox();
    const picker = await mountPicker({
      current: root,
      fzfPath: null,
      width: 40,
      height: 26,
      browse: async () => ({ status: "cancelled" }),
    });
    const footer = footerLine(picker.frame()).replace(/[│]/g, "").trim();
    expect(footer).toBe("Ctrl+F fzf");
  });

  test("maps fzf exit codes, whitespace paths and stderr summaries", () => {
    expect(fzfExitResult(0, "/tmp/my workspace\n", "")).toEqual({ status: "selected", path: "/tmp/my workspace" });
    expect(fzfExitResult(0, "/first\n/second\n", "")).toEqual({ status: "selected", path: "/first" });
    expect(fzfExitResult(0, "", "")).toEqual({ status: "cancelled" });
    expect(fzfExitResult(1, "", "")).toEqual({ status: "cancelled" });
    expect(fzfExitResult(130, "", "")).toEqual({ status: "cancelled" });
    expect(fzfExitResult(2, "", "")).toEqual({ status: "error", message: "fzf exited with code 2" });
    const long = "x".repeat(300);
    const result = fzfExitResult(2, "", `${long}\nmore`);
    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.message.startsWith("fzf exited with code 2: ")).toBe(true);
      expect(result.message.endsWith("…")).toBe(true);
      expect(result.message).not.toContain(long);
    }
  });

  test("40×20 with breadcrumb and error hides suggestions instead of overlapping footer", async () => {
    const root = mkdtempSync(join("/tmp", "atom-picker-tiny-"));
    tempDirs.push(root);
    mkdirSync(join(root, "d0"));
    const picker = await mountPicker({
      current: root,
      fzfPath: null,
      width: 40,
      height: 20,
      chrome: { breadcrumb: "Home / Configure / Gateway" },
    });
    await picker.clear(root);
    await picker.type("/missing");
    await picker.press("RETURN");

    const frame = picker.frame();
    expect(frame).toContain("Workspace does not exist");
    const footer = footerLine(frame).replace(/[│]/g, "").trim();
    expect(footer).toBe("no fzf · type a path");
    expect(footer).not.toContain("/missing");
    expect(footer).not.toContain("d0/");
    const hint = hintLine(frame).replace(/[│]/g, "").trim();
    expect(hint).toBe("↑↓ · Tab · Enter · Esc");
    const bottom = bottomBorderLine(frame);
    expect(bottom).toContain("└");
    expect(bottom).toContain("┘");

    const lines = frame.split("\n");
    const footerIndex = lines.findIndex(line => line.includes("no fzf · type a path"));
    const bottomIndex = lines.reduce(
      (found, line, index) => line.includes("└") && line.includes("┘") ? index : found,
      -1,
    );
    expect(footerIndex).toBeGreaterThanOrEqual(0);
    expect(bottomIndex).toBeGreaterThan(footerIndex);
    for (let index = footerIndex; index < bottomIndex; index++) {
      expect(lines[index]).not.toContain("▸");
      expect(lines[index]).not.toContain(root);
    }

    await picker.press("ARROW_DOWN");
    await picker.press("TAB");
    await picker.press("RETURN");
    expect(picker.submitted).toEqual([]);
    expect(picker.frame()).toContain("Workspace does not exist");

    await picker.clear("/missing");
    await picker.type(root);
    await picker.press("RETURN");
    expect(picker.submitted).toEqual([root]);

    await picker.press("ESCAPE");
    expect(picker.cancelled()).toBe(1);
  });

  test("invalid paths show inline errors without leaving the picker", async () => {
    const root = sandbox();
    const picker = await mountPicker({ current: root, fzfPath: null });
    await picker.clear(root);
    await picker.type(join(root, "file.txt"));
    await picker.press("RETURN");
    expect(picker.frame()).toContain("Workspace is not a directory");
    expect(picker.submitted).toEqual([]);
  });

  test("tilde and relative inputs resolve before submit", () => {
    const root = sandbox();
    expect(resolveWorkspacePath("~")).toBe(homedir());
    expect(resolveWorkspacePath("~", root)).toBe(root);
    expect(resolveWorkspacePath("child", homedir(), root)).toBe(join(root, "child"));
  });
});
