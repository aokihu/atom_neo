import { useEffect, useMemo, useRef, useState } from "react";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import type { InputRenderable } from "@opentui/core";
import { SelectableRow, useTheme } from "@atom-neo/tui-kit";
import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { Modal } from "../modal";
import { MenuScroll } from "./menu-scroll";

export type WorkspaceSuggestion = {
  path: string;
  label: string;
  kind: "current" | "parent" | "home" | "child" | "fzf";
};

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

type BunRuntime = {
  which(name: string): string | null;
  spawn(command: string[], options: {
    stdin: "inherit";
    stdout: "pipe";
    stderr: "inherit";
  }): { stdout: ReadableStream<Uint8Array>; exited: Promise<number> };
};

const bunRuntime = (globalThis as { Bun?: BunRuntime }).Bun;

function detectFzf(): string | null {
  try {
    return bunRuntime?.which("fzf") ?? null;
  } catch {
    return null;
  }
}

async function browseWithFzf(renderer: ReturnType<typeof useRenderer>, fzfPath: string, root: string): Promise<string | undefined> {
  if (!bunRuntime) throw new Error("fzf requires the Bun runtime");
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
    ], { stdin: "inherit", stdout: "pipe", stderr: "inherit" });
    const [output, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    if (code !== 0) return undefined;
    return output.split("\n").map(line => line.trim()).find(Boolean);
  } finally {
    if (suspended) await renderer.resume();
  }
}

export function WorkspacePicker({ current, validateWorkspace, onSubmit, onCancel, fzfPath, browse }: {
  current: string;
  validateWorkspace: (path: string) => string | undefined;
  onSubmit: (path: string) => void;
  onCancel: () => void;
  /** `undefined` detects fzf; `null` forces the local fallback. */
  fzfPath?: string | null;
  /** Test seam; skips suspension and real process spawning. */
  browse?: (root: string) => Promise<string | undefined>;
}) {
  const { colors } = useTheme();
  const { width } = useTerminalDimensions();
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

  useEffect(() => {
    if (selected >= suggestions.length) setSelected(-1);
  }, [selected, suggestions.length]);

  const submit = (raw: string) => {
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
      const picked = browse ? await browse(root) : await browseWithFzf(renderer, detected!, root);
      if (picked) submit(picked);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const choose = () => {
    if (busy) return;
    const suggestion = selected >= 0 ? suggestions[selected] : undefined;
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
      const suggestion = suggestions[selected >= 0 ? selected : Math.max(0, automatic)];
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
      titleTruncate
      width={88}
      height={20}
      interactive={false}
      onClose={onCancel}
      hint="↑/↓ select · Tab complete · Enter choose · Esc cancel"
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
            onSubmit={choose}
            backgroundColor={colors.bg.input}
            focusedBackgroundColor={colors.bg.input}
            textColor={colors.text.primary}
            placeholderColor={colors.text.muted}
          />
        </box>
        {error ? <text fg={colors.status.error} flexShrink={0}>{error}</text> : null}
        <box flexGrow={1} minHeight={0} marginTop={1}>
          <MenuScroll height={9} width="100%" focusable={false}>
            {suggestions.map((suggestion, index) => (
              <SelectableRow
                key={`${suggestion.kind}:${suggestion.path}`}
                selected={index === selected}
                label={suggestion.label}
                labelWidth={Math.max(10, contentWidth - 2)}
                truncate
              />
            ))}
          </MenuScroll>
        </box>
        <text fg={colors.text.muted} flexShrink={0} wrapMode="none" truncate>
          {fzfAvailable
            ? (busy ? "Opening fzf…" : "Ctrl+F browse with fzf")
            : "fzf not installed · type a path or choose a suggestion"}
        </text>
      </box>
    </Modal>
  );
}
