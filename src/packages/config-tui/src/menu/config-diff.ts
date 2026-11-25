export type ConfigDiffInput = {
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  envBeforeKeys?: string[];
  envAfterKeys?: string[];
};

const CONTEXT = 3;

function valueLine(path: string, value: unknown): string | undefined {
  if (value === undefined) return undefined;
  return `${path}: ${JSON.stringify(value)}`;
}

function push(lines: string[], path: string, value: unknown): void {
  const line = valueLine(path, value);
  if (line) lines.push(line);
}

/**
 * Flatten only reviewable fields. API keys, tokens and `.env` values never
 * enter this representation; env keys are handled separately.
 */
function configLines(config: Record<string, unknown>): string[] {
  const lines: string[] = [];
  const tui = config.tui as Record<string, unknown> | undefined;
  push(lines, "tui.theme", tui?.theme);

  const profiles = config.providerProfiles as Record<string, unknown> | undefined;
  if (profiles && typeof profiles === "object") {
    for (const key of Object.keys(profiles).sort()) push(lines, `providerProfiles.${key}`, profiles[key]);
  }

  const providers = config.providers as Record<string, Record<string, unknown>> | undefined;
  if (providers && typeof providers === "object") {
    for (const id of Object.keys(providers).sort()) {
      const provider = providers[id] ?? {};
      for (const key of ["models", "thinking", "baseUrl", "contextLimit"] as const) {
        push(lines, `providers.${id}.${key}`, provider[key]);
      }
    }
  }

  const gateway = config.gateway as Record<string, unknown> | undefined;
  push(lines, "gateway.port", gateway?.port);
  const transport = config.transport as Record<string, unknown> | undefined;
  push(lines, "transport.maxOutputTokens", transport?.maxOutputTokens);
  return lines;
}

type Op = { kind: " " | "-" | "+"; text: string };

function diffOps(before: string[], after: string[]): Op[] {
  const rows = before.length + 1;
  const cols = after.length + 1;
  const matrix = Array.from({ length: rows }, () => new Uint32Array(cols));
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      matrix[i]![j] = before[i] === after[j]
        ? matrix[i + 1]![j + 1]! + 1
        : Math.max(matrix[i + 1]![j]!, matrix[i]![j + 1]!);
    }
  }

  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length && j < after.length) {
    if (before[i] === after[j]) {
      ops.push({ kind: " ", text: before[i]! });
      i++;
      j++;
    } else if (matrix[i + 1]![j]! >= matrix[i]![j + 1]!) {
      ops.push({ kind: "-", text: before[i]! });
      i++;
    } else {
      ops.push({ kind: "+", text: after[j]! });
      j++;
    }
  }
  while (i < before.length) ops.push({ kind: "-", text: before[i++]! });
  while (j < after.length) ops.push({ kind: "+", text: after[j++]! });
  return ops;
}

function fileDiff(label: string, before: string[], after: string[]): string {
  const ops = diffOps(before, after);
  if (!ops.some(op => op.kind !== " ")) return "";

  const positions: Array<{ before: number; after: number }> = [];
  let beforeLine = 0;
  let afterLine = 0;
  for (const op of ops) {
    positions.push({ before: beforeLine + 1, after: afterLine + 1 });
    if (op.kind !== "+") beforeLine++;
    if (op.kind !== "-") afterLine++;
  }

  const hunks: Array<{ start: number; end: number }> = [];
  for (let index = 0; index < ops.length; index++) {
    if (ops[index]!.kind === " ") continue;
    const start = Math.max(0, index - CONTEXT);
    const end = Math.min(ops.length, index + CONTEXT + 1);
    const last = hunks[hunks.length - 1];
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else hunks.push({ start, end });
  }

  const output: string[] = [`--- ${label}`, `+++ ${label}`];
  for (const hunk of hunks) {
    const slice = ops.slice(hunk.start, hunk.end);
    const beforeCount = slice.filter(op => op.kind !== "+").length;
    const afterCount = slice.filter(op => op.kind !== "-").length;
    const start = positions[hunk.start]!;
    output.push(`@@ -${start.before},${beforeCount} +${start.after},${afterCount} @@`);
    for (const op of slice) output.push(`${op.kind}${op.text}`);
  }
  return output.join("\n");
}

function envKeyLines(keys: string[] | undefined): string[] {
  return [...new Set(keys ?? [])].sort().map(key => `env.${key}`);
}

/**
 * Build a review-only unified diff; returns "" when nothing changed.
 * One synthetic file keeps config and env-key changes in a single diff view.
 */
export function buildConfigDiff(input: ConfigDiffInput): string {
  return fileDiff(
    "config.json + .env (keys only)",
    [...configLines(input.before), ...envKeyLines(input.envBeforeKeys)],
    [...configLines(input.after), ...envKeyLines(input.envAfterKeys)],
  );
}
