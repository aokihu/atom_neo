import { redactProviderApiKey } from "@atom-neo/shared";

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

/** Strip credentials, query strings and fragments from review output. */
export function sanitizeBaseUrl(value: string): string {
  const trimmed = value.trim();
  try {
    const url = new URL(trimmed);
    const path = url.pathname === "/" ? "" : url.pathname;
    return `${url.protocol}//${url.host}${path}`;
  } catch {
    const cut = trimmed.search(/[?#]/);
    return cut >= 0 ? trimmed.slice(0, cut) : trimmed;
  }
}

const SECRET_KEY = String.raw`(?:"|')?(?:[A-Za-z0-9_.-]*(?:token|secret|api[_-]?key|password|authorization)[A-Za-z0-9_.-]*)(?:"|')?`;
const BARE_VALUE = String.raw`[^\s,;}\]]+`;

/** Mask secret field values and URL query/userinfo in diagnostics text. */
export function redactDiagnosticText(text: string): string {
  const placeholder = "\u0000REDACTED\u0000";
  return text
    .replace(/https?:\/\/[^\s"'<>),]+/gi, url => sanitizeBaseUrl(url))
    .replace(
      new RegExp(`(${SECRET_KEY}\\s*[:=]\\s*)(?:bearer|basic|digest)\\s+${BARE_VALUE}`, "gi"),
      `$1${placeholder}`,
    )
    .replace(
      new RegExp(`(${SECRET_KEY}\\s*[:=]\\s*)(?:"[^"]*"|'[^']*'|${BARE_VALUE})`, "gi"),
      `$1${placeholder}`,
    )
    .replaceAll(placeholder, "[redacted]");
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

  const decision = config.decisionMode as Record<string, unknown> | undefined;
  push(lines, "decisionMode.prediction", decision?.prediction);
  push(lines, "decisionMode.postConversation", decision?.postConversation);
  push(lines, "decisionMode.continuation", decision?.continuation);

  const providers = config.providers as Record<string, Record<string, unknown>> | undefined;
  if (providers && typeof providers === "object") {
    for (const id of Object.keys(providers).sort()) {
      const provider = providers[id] ?? {};
      push(lines, `providers.${id}.apiKeyEnv`, redactProviderApiKey(provider.apiKeyEnv));
      for (const key of ["type", "protocol", "models", "thinking", "contextLimit"] as const) {
        push(lines, `providers.${id}.${key}`, provider[key]);
      }
      if (typeof provider.baseUrl === "string") {
        push(lines, `providers.${id}.baseUrl`, sanitizeBaseUrl(provider.baseUrl));
      }
    }
  }

  const gateway = config.gateway as Record<string, unknown> | undefined;
  push(lines, "gateway.port", gateway?.port);
  const clients = gateway?.clients;
  if (Array.isArray(clients)) {
    for (const client of clients) {
      if (!client || typeof client !== "object") continue;
      const entry = client as Record<string, unknown>;
      const id = typeof entry.id === "string" ? entry.id : "(unknown)";
      push(lines, `gateway.clients.${id}.id`, entry.id);
      const pkg = entry.package as Record<string, unknown> | undefined;
      const source = pkg && typeof pkg === "object"
        ? `${String(pkg.id ?? "")}@${String(pkg.version ?? "")}`
        : typeof entry.directory === "string" ? entry.directory : undefined;
      push(lines, `gateway.clients.${id}.source`, source);
      push(lines, `gateway.clients.${id}.stdio`, entry.stdio);
    }
  }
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
