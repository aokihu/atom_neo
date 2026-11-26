import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { act } from "react";
import { createRoot } from "@opentui/react";
import { createTestRenderer } from "@opentui/core/testing";
import { ThemeProvider } from "@atom-neo/tui-kit";
import { WorkspacePicker, buildWorkspaceSuggestions, resolveWorkspacePath } from "./workspace-picker";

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
  browse?: (root: string) => Promise<string | undefined>;
  onSubmit?: (path: string) => void;
  onCancel?: () => void;
}) {
  const reactEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  reactEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  const setup = await createTestRenderer({ width: 100, height: 30 });
  const root = createRoot(setup.renderer);
  const submitted: string[] = [];
  let cancelled = 0;
  await act(async () => root.render(
    <ThemeProvider theme="edex">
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
      browse: async () => join(root, "beta"),
    });
    expect(picked.frame()).toContain("Browse with fzf…");
    await picked.press("f", { ctrl: true });
    expect(picked.submitted).toEqual([join(root, "beta")]);

    const cancelled = await mountPicker({
      current: root,
      fzfPath: null,
      browse: async () => undefined,
    });
    await cancelled.press("f", { ctrl: true });
    expect(cancelled.submitted).toEqual([]);
    expect(cancelled.cancelled()).toBe(0);
    expect(cancelled.frame()).toContain("Workspace path");

    const failed = await mountPicker({
      current: root,
      fzfPath: null,
      browse: async () => { throw new Error("fzf failed"); },
    });
    await failed.press("f", { ctrl: true });
    expect(failed.submitted).toEqual([]);
    expect(failed.frame()).toContain("fzf failed");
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
