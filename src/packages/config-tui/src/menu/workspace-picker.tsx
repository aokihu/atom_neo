import { useEffect, useMemo, useRef, useState } from "react";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import type { InputRenderable } from "@opentui/core";
import { SelectableRow, useTheme } from "@atom-neo/tui-kit";
import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { Modal } from "../modal";
import { MenuScroll } from "./menu-scroll";
import { useMenuChrome } from "./menu-frame";

export type WorkspaceSuggestion = {
  path: string;
  label: string;
  kind: "current" | "parent" | "home" | "child" | "fzf";
};

export type WorkspaceBrowseResult =
  | { status: "selected"; path: string }
  | { status: "cancelled" }
  | { status: "error"; message: string };

export function expandHomePath(path: string, home = homedir()): string {
  const trimmed = path.trim();
  if (trimmed === "~") return home;
  if (trimmed.startsWith("~/")) return join(home, trimmed.slice(2));
  return trimmed;
}

export function resolveWorkspacePath(path: string, home = homedir(), cwd = process.cwd()): string {
  const expanded = expandHomePath(path, home);
  return resolve(cwd, expanded || ".");
}

function isDirectory(path: string): boolean {
  try {
    return existsSync(path) && statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function childDirectories(input: string, limit: number, base: string): string[] {
  const expanded = expandHomePath(input);
  const resolved = resolve(base, expanded || ".");
  const probe = isDirectory(resolved) ? resolved : dirname(resolved);
  const prefix = isDirectory(resolved) ? "" : basename(resolved).toLowerCase();
  let entries;
  try {
    entries = readdirSync(probe, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter(entry => entry.isDirectory())
    .filter(entry => !prefix || entry.name.toLowerCase().startsWith(prefix))
    .map(entry => join(probe, entry.name))
    .sort((a, b) => a.localeCompare(b))
    .slice(0, limit);
}

/** Local suggestions only; never scans beyond the input's direct children. */
export function buildWorkspaceSuggestions(
  input: string,
  current: string,
  fzfAvailable: boolean,
): WorkspaceSuggestion[] {
  const suggestions: WorkspaceSuggestion[] = [];
  const seen = new Set<string>();
  const add = (path: string, label: string, kind: WorkspaceSuggestion["kind"]) => {
    if (seen.has(path)) return;
    seen.add(path);
    suggestions.push({ path, label, kind });
  };

  add(resolveWorkspacePath(current), current, "current");
  const parent = dirname(resolveWorkspacePath(current));
  if (parent !== resolveWorkspacePath(current)) add(parent, parent, "parent");
  const home = homedir();
  add(home, "~", "home");
  for (const path of childDirectories(input || current, 12, resolveWorkspacePath(current))) {
    add(path, path, "child");
  }
  if (fzfAvailable) add("", "Browse with fzf…", "fzf");
  return suggestions;
}

export function fzfRoot(input: string, current: string): string {
  const base = resolveWorkspacePath(current);
  const expanded = resolveWorkspacePath(input || current, homedir(), base);
  if (isDirectory(expanded)) return expanded;
  const parent = dirname(expanded);
  return isDirectory(parent) ? parent : base;
}

/** Narrow terminals show short, distinguishable labels; wide terminals keep full paths. */
export function shortSuggestionLabel(suggestion: WorkspaceSuggestion): string {
  switch (suggestion.kind) {
    case "current": return "current";
    case "parent": {
      const name = basename(suggestion.path);
      return name ? `../${name}` : "..";
    }
    case "home": return "~";
    case "child": return `${basename(suggestion.path)}/`;
    case "fzf": return suggestion.label;
  }
}

type BunRuntime = {
  which(name: string): string | null;
  spawn(command: string[], options: {
    stdin: "inherit";
    stdout: "pipe";
    stderr: "pipe";
  }): {
    stdout: ReadableStream<Uint8Array>;
    stderr: ReadableStream<Uint8Array>;
    exited: Promise<number>;
  };
};

const bunRuntime = (globalThis as { Bun?: BunRuntime }).Bun;

function detectFzf(): string | null {
  try {
    return bunRuntime?.which("fzf") ?? null;
  } catch {
    return null;
  }
}

function stderrSummary(stderr: string): string {
  const first = stderr.split("\n").map(line => line.trim()).find(Boolean);
  if (!first) return "";
  return first.length > 160 ? `${first.slice(0, 157)}…` : first;
}

/** fzf exits 1/130 for cancel/no-match; other non-zero codes are errors. */
export function fzfExitResult(code: number, stdout: string, stderr: string): WorkspaceBrowseResult {
  if (code === 130 || code === 1) return { status: "cancelled" };
  if (code !== 0) {
    const summary = stderrSummary(stderr);
    return { status: "error", message: `fzf exited with code ${code}${summary ? `: ${summary}` : ""}` };
  }
  const path = stdout.split("\n").map(line => line.trim()).find(Boolean);
  return path ? { status: "selected", path } : { status: "cancelled" };
}

async function browseWithFzf(renderer: ReturnType<typeof useRenderer>, fzfPath: string, root: string): Promise<WorkspaceBrowseResult> {
  if (!bunRuntime) return { status: "error", message: "fzf requires the Bun runtime" };
  let suspended = false;
  try {
    await renderer.suspend();
    suspended = true;
    const proc = bunRuntime.spawn([
      fzfPath,
      "--walker=dir,follow,hidden",
      `--walker-root=${root}`,
      "--walker-skip=node_modules,.git,Library,Applications",
      "--height=~70%",
      "--layout=reverse",
      "--prompt=Workspace > ",
      "--border",
      "--info=inline",
    ], { stdin: "inherit", stdout: "pipe", stderr: "pipe" });
    const [output, stderr, code] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    return fzfExitResult(code, output, stderr);
  } finally {
    if (suspended) await renderer.resume();
  }
}

/**
 * Input-driven workspace autocomplete. Version/breadcrumb come from the
 * surrounding MenuChromeProvider; narrow terminals use short basename labels.
 */
export function WorkspacePicker({ current, validateWorkspace, onSubmit, onCancel, fzfPath, browse }: {
  current: string;
  validateWorkspace: (path: string) => string | undefined;
  onSubmit: (path: string) => void;
  onCancel: () => void;
  /** `undefined` detects fzf; `null` forces the local fallback. */
  fzfPath?: string | null;
  /** Test seam; skips suspension and real process spawning. */
  browse?: (root: string) => Promise<WorkspaceBrowseResult>;
}) {
  const { colors } = useTheme();
  const { width, height: terminalHeight } = useTerminalDimensions();
  const { version, breadcrumb } = useMenuChrome();
  const renderer = useRenderer();
  const inputRef = useRef<InputRenderable>(null);
  const [value, setValue] = useState(current);
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const detected = useMemo(() => fzfPath === undefined ? detectFzf() : fzfPath, [fzfPath]);
  const fzfAvailable = Boolean(browse || detected);
  const suggestions = useMemo(
    () => buildWorkspaceSuggestions(value, current, fzfAvailable),
    [value, current, fzfAvailable],
  );
  const contentWidth = Math.min(88, Math.max(20, width - 4)) - 4;
  const compactHints = width < 60;
  const compactLabels = contentWidth < 64;
  const displaySuggestions = compactLabels
    ? suggestions.map(suggestion => ({ ...suggestion, label: shortSuggestionLabel(suggestion) }))
    : suggestions;
  const centeredTop = Math.floor(terminalHeight / 4);
  const modalHeight = Math.min(20, Math.max(6, terminalHeight - centeredTop - 2));
  const usableRows = modalHeight - 2 - 1 - 2 - (breadcrumb ? 1 : 0);
  const baseRows = 1 + 3 + (error ? 1 : 0) + 1;
  const suggestionSpace = usableRows - baseRows - 1;
  const maxVisible = suggestionSpace >= 1 ? Math.min(6, suggestionSpace) : 0;
  const windowStart = selected < 0 || maxVisible === 0
    ? 0
    : Math.max(0, Math.min(selected - Math.floor(maxVisible / 2), displaySuggestions.length - maxVisible));
  const visibleSuggestions = displaySuggestions.slice(windowStart, windowStart + maxVisible);

  useEffect(() => {
    if (selected >= suggestions.length) setSelected(-1);
  }, [selected, suggestions.length]);

  const submit = (raw: string) => {
    if (!raw.trim()) {
      setError("Workspace path is required");
      return;
    }
    const target = resolveWorkspacePath(raw, homedir(), resolveWorkspacePath(current));
    const problem = validateWorkspace(target);
    if (problem) {
      setError(problem);
      return;
    }
    try {
      readdirSync(target);
    } catch {
      setError(`Cannot read directory: ${target}`);
      return;
    }
    onSubmit(target);
  };

  const runFzf = async () => {
    if (busy || !fzfAvailable) return;
    setBusy(true);
    setError("");
    try {
      const root = fzfRoot(value, current);
      const result = browse ? await browse(root) : await browseWithFzf(renderer, detected!, root);
      if (result.status === "selected") submit(result.path);
      else if (result.status === "error") setError(result.message);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const choose = () => {
    if (busy) return;
    const suggestion = maxVisible > 0 && selected >= 0 ? suggestions[selected] : undefined;
    if (suggestion?.kind === "fzf") {
      void runFzf();
      return;
    }
    submit(suggestion?.path ?? value);
  };

  useKeyboard((event) => {
    if (busy) return;
    const key = event.name.toLowerCase();
    if (event.ctrl && key === "f") {
      void runFzf();
      return;
    }
    if (event.ctrl || event.meta) return;
    if (maxVisible === 0 && (key === "up" || key === "down" || key === "tab")) return;
    if (key === "up" || key === "down") {
      const firstChild = suggestions.findIndex(item => item.kind === "child");
      const delta = key === "down" ? 1 : -1;
      setSelected(previous => {
        if (previous < 0) {
          return key === "down" ? Math.max(0, firstChild) : suggestions.length - 1;
        }
        return (previous + delta + suggestions.length) % suggestions.length;
      });
    } else if (key === "tab") {
      const automatic = suggestions.findIndex(item => item.kind === "child");
      if (selected < 0 && automatic < 0) return;
      const suggestion = suggestions[selected >= 0 ? selected : automatic];
      if (!suggestion || suggestion.kind === "fzf") return;
      setValue(suggestion.path);
      setSelected(suggestions.indexOf(suggestion));
      setError("");
    } else if (key === "escape") {
      onCancel();
    }
  });

  return (
    <Modal
      open
      title="ATOM NEO · Workspace"
      breadcrumb={breadcrumb}
      headerRight={version ? <text fg={colors.text.muted} wrapMode="none">v{version}</text> : undefined}
      titleTruncate
      width={88}
      height={modalHeight}
      titlePadding={0}
      interactive={false}
      onClose={onCancel}
      hint={compactHints ? "↑↓ · Tab · Enter · Esc" : "↑/↓ select · Tab complete · Enter choose · Esc cancel"}
      hintTruncate
    >
      <box flexDirection="column" flexGrow={1} minHeight={0}>
        <text fg={colors.text.secondary} flexShrink={0}>Workspace path</text>
        <box
          border
          borderStyle="single"
          borderColor={colors.border.default}
          paddingX={1}
          backgroundColor={colors.bg.input}
          flexShrink={0}
        >
          <input
            ref={inputRef}
            value={value}
            placeholder={current}
            focused
            onInput={(next) => {
              setValue(next);
              setSelected(-1);
              setError("");
            }}
            onKeyDown={(event) => {
              const key = event.name.toLowerCase();
              if (key === "up" || key === "down" || key === "tab") event.preventDefault();
            }}
            onSubmit={choose}
            backgroundColor={colors.bg.input}
            focusedBackgroundColor={colors.bg.input}
            textColor={colors.text.primary}
            placeholderColor={colors.text.muted}
          />
        </box>
        {error ? (
          <text fg={colors.status.error} flexShrink={0} wrapMode="none" truncate>{error}</text>
        ) : null}
        {maxVisible > 0 ? (
          <box flexGrow={1} minHeight={0} marginTop={1}>
            <MenuScroll height={maxVisible} width="100%" focusable={false}>
              {visibleSuggestions.map((suggestion, index) => {
                const itemIndex = windowStart + index;
                return (
                  <SelectableRow
                    key={`${suggestion.kind}:${suggestion.path}`}
                    selected={itemIndex === selected}
                    label={suggestion.label}
                    labelWidth={Math.max(10, contentWidth - 2)}
                    truncate
                  />
                );
              })}
            </MenuScroll>
          </box>
        ) : null}
        <text fg={colors.text.muted} flexShrink={0} wrapMode="none" truncate>
          {fzfAvailable
            ? (busy ? "Opening fzf…" : compactHints ? "Ctrl+F fzf" : "Ctrl+F browse with fzf")
            : compactHints ? "no fzf · type a path" : "fzf not installed · type a path or choose a suggestion"}
        </text>
      </box>
    </Modal>
  );
}
