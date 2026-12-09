import { useEffect, useState } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { FieldInput, Spinner, useTerminalIntegration, useTheme } from "@atom-neo/tui-kit";
import { redactDiagnosticText } from "../menu/config-diff";
import { MENU_READER_HEIGHT, MenuPage, MenuScreen, truncateByWidth, useMenuChrome } from "../menu/menu-frame";
import { MenuScroll } from "../menu/menu-scroll";
import { MenuSelect } from "../menu/menu-select";
import { parsePort } from "../wizard-logic";
import {
  fetchGatewayDiagnostics,
  fetchGatewayInstances,
  gatewayAction,
  saveGatewayInstance,
} from "../gateway-status";
import type {
  GatewayDiagnostics,
  GatewayInstanceActions,
  GatewayInstanceStatus,
} from "../gateway-status";
import { GatewayInstanceForm } from "./GatewayInstanceForm";
import { GatewayClientCatalog } from "./GatewayClientCatalog";
import { splitFieldValues } from "../gateway-instance-form";

type View = "clients" | "actions" | "check" | "logs" | "port" | "install" | "dev-help" | "load-dir" | "load-id" | "pack" | "edit";
type Item = { key: string; label: string; detail?: string };

function sourceLabel(client: GatewayInstanceStatus): string {
  return client.source.type === "package"
    ? `package ${client.source.id}@${client.source.version}`
    : `directory ${client.source.directory}`;
}

function lastError(client: GatewayInstanceStatus): string | undefined {
  const events = client.diagnostics.filter(event => event.level === "error" || event.level === "warn");
  return events.length > 0 ? events[events.length - 1]!.message : undefined;
}

const CLIENT_KEY_PREFIX = "client:";

function isRegistered(client: GatewayInstanceStatus): boolean {
  return client.registered !== false;
}

function clientItems(clients: GatewayInstanceStatus[]): Item[] {
  return clients.map(client => ({
    key: `${CLIENT_KEY_PREFIX}${client.id}`,
    label: client.id,
    detail: isRegistered(client)
      ? `${client.state} · ${client.platform} · :${client.port} · ${sourceLabel(client)}${lastError(client) ? ` · ${lastError(client)}` : ""}`
      : `configured · unregistered · ${sourceLabel(client)}`,
  }));
}

const ACTION_ITEMS: Item[] = [
  { key: "start", label: "Start" },
  { key: "stop", label: "Stop" },
  { key: "reload", label: "Reload" },
  { key: "check", label: "Check platform credentials" },
  { key: "logs", label: "Diagnostics / logs" },
  { key: "edit", label: "Edit configuration" },
  { key: "pack", label: "Export client package" },
  { key: "back", label: "‹ back" },
];

const CONFIGURED_ACTION_ITEMS: Item[] = [
  { key: "register", label: "Register with Gateway" },
  { key: "edit", label: "Edit configuration" },
  { key: "pack", label: "Export client package" },
  { key: "back", label: "‹ back" },
];

function actionItems(client: GatewayInstanceStatus, developerMode: boolean): Item[] {
  const items = isRegistered(client) ? ACTION_ITEMS : CONFIGURED_ACTION_ITEMS;
  return items.filter(item => item.key !== "pack" || (developerMode && client.source.type === "directory"));
}

export function GatewayModal({ sandbox, port, gatewayActions, breadcrumb: breadcrumbOverride, externalNotice, suspended = false, onSubmit, onBack, onWorkspaceRequested }: {
  sandbox: string;
  port: number;
  gatewayActions?: GatewayInstanceActions;
  breadcrumb?: string;
  externalNotice?: string;
  suspended?: boolean;
  onSubmit?: (port: number) => void;
  onBack: () => void;
  onWorkspaceRequested?: () => void;
}) {
  const { colors, syntaxStyle } = useTheme();
  const { breadcrumb: contextBreadcrumb } = useMenuChrome();
  const { height } = useTerminalDimensions();
  const breadcrumb = breadcrumbOverride ?? contextBreadcrumb;
  const [clients, setClients] = useState<GatewayInstanceStatus[] | null | undefined>(undefined);
  const [offline, setOffline] = useState(false);
  const [view, setView] = useState<View>("clients");
  const [selected, setSelected] = useState(0);
  const [clientSelection, setClientSelection] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeId, setActiveId] = useState<string>();
  const [diagnostics, setDiagnostics] = useState<GatewayDiagnostics>();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState("");
  const terminal = useTerminalIntegration();
  const developer = gatewayActions?.developer;

  const diagnosticsText = (mode: "check" | "logs"): string => {
    const lines = diagnostics?.events ?? [];
    return [
      ...(mode === "check"
        ? [
            `Client check: ${diagnostics?.client.status ?? "unknown"}`,
            ...(diagnostics?.client.status === "ok"
              ? diagnostics.client.checks.map(check => `  ${JSON.stringify(check)}`)
              : []),
            ...(diagnostics?.client.status === "unreachable"
              ? [`Client diagnostics: ${diagnostics.client.error}`]
              : []),
            "",
          ]
        : []),
      lines.length === 0 ? "No diagnostic events." : `${lines.length} local event(s)`,
      ...lines.map(event => `${event.at} ${event.level} ${event.stage}: ${event.message}`),
    ].join("\n");
  };

  useKeyboard((event) => {
    if (suspended || event.ctrl || event.meta) return;
    const key = event.name.toLowerCase();
    if (onWorkspaceRequested && !busy && (view === "clients" || view === "actions") && key === "w") {
      onWorkspaceRequested();
      return;
    }
    if ((view === "actions" || view === "dev-help") && !busy && (key === "escape" || key === "left")) {
      open("clients");
      return;
    }
    if ((view !== "check" && view !== "logs") || key !== "c") return;
    const text = redactDiagnosticText(diagnosticsText(view));
    setNotice(terminal.copy(text) ? "Copied diagnostics" : "Clipboard unavailable");
  });

  const active = clients?.find(client => client.id === activeId);

  const refresh = async () => {
    setError("");
    try {
      const result = await fetchGatewayInstances(sandbox, gatewayActions);
      setClients(result.instances);
      setOffline(result.offline);
    } catch (err) {
      setClients(null);
      setOffline(false);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void refresh();
  }, [sandbox, gatewayActions]);

  const open = (next: View) => {
    setError("");
    setNotice("");
    setView(next);
    setSelected(0);
  };

  const runAction = async (action: "start" | "stop" | "reload" | "register") => {
    if (!active || busy) return;
    setError("");
    setBusy(`${action} ${active.id}…`);
    terminal.working(`${action} ${active.id}…`);
    try {
      await gatewayAction(sandbox, action, active.id);
      await refresh();
      open("clients");
      setNotice(`${action} ${active.id}: ok`);
      terminal.done(`${action} ${active.id}: ok`);
      if (action === "reload") terminal.notify(`Reload completed: ${active.id}`, "ATOM NEO");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      terminal.error(message);
      if (action === "reload") terminal.notify(`Reload failed: ${active.id}`, "ATOM NEO");
    } finally {
      setBusy("");
    }
  };

  const showDiagnostics = async (mode: "check" | "logs") => {
    if (!active || busy) return;
    if (!isRegistered(active)) {
      setError("Register this instance before checking platform diagnostics");
      return;
    }
    setError("");
    setBusy("Loading diagnostics…");
    terminal.working("Loading diagnostics…");
    try {
      setDiagnostics(await fetchGatewayDiagnostics(sandbox, active.id));
      open(mode);
      terminal.done("Diagnostics loaded");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      terminal.error(message);
    } finally {
      setBusy("");
    }
  };

  const runDeveloperAction = async (action: "load" | "pack", value: string, id?: string) => {
    if (!developer || busy) return;
    setError("");
    setBusy(`${action} ${value}…`);
    terminal.working(`${action} ${value}…`);
    try {
      const result = action === "load" ? await developer.load(value, id || undefined) : await developer.pack(value);
      await refresh();
      open("clients");
      setClientSelection(0);
      setNotice(result.trim() || `${action}: ok`);
      terminal.done(`${action}: ok`);
      if (action !== "pack") terminal.notify(`${action} completed`, "ATOM NEO");
    } catch (err) {
      await refresh();
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      terminal.error(message);
      if (action !== "pack") terminal.notify(`${action} failed`, "ATOM NEO");
    } finally {
      setBusy("");
    }
  };

  const saveEdit = async (values: Record<string, string>) => {
    if (!active || busy) return;
    const { secrets } = splitFieldValues(active.config, values);
    setBusy(`Saving ${active.id}…`);
    try {
      saveGatewayInstance(sandbox, active, values, secrets);
      await refresh();
      open("clients");
      setNotice(`Saved ${active.id}; ${isRegistered(active) ? "restart/reload to apply" : "configured, not registered"}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy("");
    }
  };

  if (view === "check" || view === "logs") {
    const content = redactDiagnosticText(diagnosticsText(view));
    return (
      <MenuPage title={`Gateway Clients / ${view === "check" ? "Client check" : "Diagnostics"}`}
        workspace={sandbox} breadcrumb={breadcrumb} height={MENU_READER_HEIGHT} onClose={() => open("actions")}
        hint="C copy · PgUp/PgDn scroll · Esc back">
        <text fg={colors.text.bright}>Client: {activeId}</text>
        {notice ? <text fg={colors.status.success} flexShrink={0}>{notice}</text> : null}
        <MenuScroll flexGrow={1} focusable focused>
          {syntaxStyle ? <code content={content} filetype="text" syntaxStyle={syntaxStyle} selectable width="100%" />
            : <text>{content}</text>}
        </MenuScroll>
      </MenuPage>
    );
  }

  const devLabel = developer ? "" : " · Dev";
  const items: Item[] = [
    ...clientItems(clients ?? []),
    { key: "refresh", label: "Refresh", detail: "Reload Gateway status and configured clients." },
    ...(gatewayActions?.catalog ? [{ key: "install", label: "Install client package", detail: "Browse the client catalog." }] : []),
    { key: "load", label: `Load client directory${devLabel}`, detail: "Use a development client from a local directory." },
    { key: "pack", label: `Export client package${devLabel}`, detail: "Create an installable archive in the client's dist/." },
    ...(onSubmit ? [{ key: "port", label: "Gateway port", detail: `Listening port: ${port}` }] : []),
    { key: "back", label: "‹ Back", detail: "Return to the previous menu." },
  ];

  function activate(key: string, enterPane = false) {
    if (key === "back") { if (!enterPane) onBack(); }
    else if (key === "refresh") { if (!enterPane) void refresh(); }
    else if (key === "install" || (key === "port" && onSubmit)) open(key);
    else if (key === "load" || key === "pack") {
      if (!developer) {
        open("dev-help");
        return;
      }
      setDraft("");
      open(key === "load" ? "load-dir" : key);
    } else if (key.startsWith(CLIENT_KEY_PREFIX)) {
      setActiveId(key.slice(CLIENT_KEY_PREFIX.length));
      open("actions");
    }
  }

  const backToClients = () => { if (!busy) open("clients"); };

  function pane(item: Item, width: number) {
    if (view === "edit" && active) return (
      <GatewayInstanceForm title={`${active.id} / Configuration`} mode="edit"
        fields={active.config} initialValues={active.clientArgs} configuredSecrets={active.secretFields}
        error={error} pane={{ width, focused: !suspended && !busy }} onSubmit={saveEdit}
        onCancel={() => { if (!busy) open("actions"); }} />
    );
    if (view === "port" && onSubmit) return (
      <>
        <text fg={colors.text.secondary} wrapMode="none" truncate flexShrink={0}>Current port: {port} · 1–65535</text>
        <FieldInput label="Gateway port" value={String(port)} placeholder="1–65535" error={error} confirmLabel="Apply"
          onSubmit={text => {
            const parsed = parsePort(text);
            if (parsed === undefined) { setError("Port must be an integer between 1 and 65535"); return; }
            try { onSubmit(parsed); } catch (caught) {
              setError(caught instanceof Error ? caught.message : String(caught));
              return;
            }
            open("clients");
            setNotice("Port updated in Configure draft");
          }}
          onCancel={backToClients} />
        {!error || height >= 23 ? (
          <text fg={colors.text.muted} wrapMode="none" truncate flexShrink={0}>Save in Configure, then restart.</text>
        ) : null}
      </>
    );
    if (view === "install" && gatewayActions?.catalog) return (
      <GatewayClientCatalog catalog={gatewayActions.catalog} onBack={backToClients} onInstalled={message => {
        open("clients");
        setNotice(message);
      }} />
    );
    if (view === "dev-help" || (view === "clients" && !developer && (item.key === "load" || item.key === "pack"))) return (
      <>
        <text fg={colors.text.bright}>{item.label}</text>
        <text fg={colors.text.secondary}>Enable developer mode and reopen:</text>
        <text fg={colors.accent.brand}>ATOM_GATEWAY_DEV=1 atom menu</text>
      </>
    );
    if (view === "clients" && item.key === "refresh" && !onSubmit) return (
      <>
        <text fg={colors.text.bright}>Refresh</text>
        <text fg={colors.text.secondary} wrapMode="none" truncate>{item.detail}</text>
        <text fg={colors.text.secondary}>Configured port: {port}</text>
        <text fg={colors.text.muted}>Edit in Configure › Gateway.</text>
      </>
    );
    if (view === "load-id") return (
      <FieldInput key="load-id" label="Instance ID (optional)" value="" placeholder="manifest.id" error={error}
        onSubmit={id => void runDeveloperAction("load", draft, id)} onCancel={backToClients} />
    );
    if (view === "load-dir" || view === "pack") {
      const label = view === "load-dir" ? "Client directory" : "Client directory to export";
      return (
        <FieldInput key={view} label={label} value={draft} error={error}
          onSubmit={value => {
            if (busy) return;
            if (!value) { setError(`${label} is required`); return; }
            setDraft(value);
            if (view === "load-dir") open("load-id");
            else void runDeveloperAction("pack", value);
          }} onCancel={backToClients} />
      );
    }

    const client = view === "actions" ? active : clients?.find(entry => item.key === CLIENT_KEY_PREFIX + entry.id);
    if (!client) return;
    const options = actionItems(client, Boolean(developer));
    return (
      <>
        <text fg={colors.text.bright} wrapMode="none" truncate flexShrink={0}>{client.id}</text>
        <text fg={colors.text.secondary} wrapMode="none" truncate flexShrink={0}>{sourceLabel(client)}</text>
        {isRegistered(client)
          ? <text fg={colors.text.secondary} wrapMode="none" truncate flexShrink={0}>{client.state} · {client.platform} · port {client.port}</text>
          : <text fg={colors.status.warning} flexShrink={0}>Configured · Unregistered</text>}
        {client.descriptionError ? <text fg={colors.status.error} wrapMode="none" truncate>Manifest: {client.descriptionError}</text> : null}
        {lastError(client) ? <text fg={colors.status.error} wrapMode="none" truncate>{lastError(client)}</text> : null}
        <MenuSelect
          options={options.map(option => ({ key: option.key, label: truncateByWidth(option.label, width - 4) }))}
          selected={selected}
          onSelectionChange={setSelected}
          onActivate={(_index, option) => {
            const { key } = option;
            if (key === "back") backToClients();
            else if (key === "start" || key === "stop" || key === "reload" || key === "register") void runAction(key);
            else if (key === "check" || key === "logs") void showDiagnostics(key);
            else if (key === "edit") open("edit");
            else if (key === "pack" && client.source.type === "directory") {
              setDraft(client.source.directory);
              open("pack");
            }
          }}
          height={Math.max(1, Math.min(options.length, height - 12))}
          focused={view === "actions" && !suspended && !busy}
          showDescription={false}
        />
      </>
    );
  }

  const editing = view !== "clients";
  const workspaceHint = onWorkspaceRequested ? " · W workspace" : "";
  const hint = view === "clients" ? `↑/↓ select · Enter open${workspaceHint} · Esc back`
    : view === "actions" ? `↑/↓ actions · Enter run${workspaceHint} · Esc clients`
    : view === "edit" ? "↑/↓ field · Enter edit · Tab actions · Esc back"
    : view === "dev-help" ? "Esc clients"
    : view === "install" ? "↑/↓ select · Enter install · Tab actions · Esc clients"
    : view === "port" ? "Enter apply · Tab actions · Esc clients" : "Enter apply · Esc clients";
  return (
    <MenuScreen title="Gateway Clients" workspace={sandbox} breadcrumb={breadcrumb}
      items={items} selectedIndex={clientSelection} onSelectionChange={setClientSelection}
      onSelect={activate} onEnterPane={key => activate(key, true)} onBack={onBack}
      paneFocused={editing} suspended={editing || suspended}
      renderPane={pane} hint={hint}
      error={view === "clients" || view === "actions" ? error : undefined}
      notice={notice || externalNotice}>
      {clients === undefined ? <text fg={colors.text.muted}>Loading…</text> : null}
      {clients === null ? <text fg={colors.status.error}>Unable to load Gateway status.</text> : null}
      {offline ? <text fg={colors.status.warning}>OFFLINE — config-only entries remain editable</text> : null}
      {clients && !clients.length && !offline ? <text fg={colors.text.muted}>No configured clients.</text> : null}
      {busy ? <Spinner label={busy} /> : null}
    </MenuScreen>
  );
}
