import { useEffect, useRef, useState } from "react";
import { useKeyboard } from "@opentui/react";
import { stringWidth } from "@atom-neo/shared";
import { useTerminalIntegration, useTheme } from "@atom-neo/tui-kit";
import { MenuConfirm, truncateMiddle } from "./menu-frame";
import type { ServiceState } from "./menu-frame";
import { MenuSelect } from "./menu-select";
import type { MenuActions, SessionSummary } from "./menu-types";

function sessionDetails(entry: SessionSummary): string {
  const status = entry.active ? "active" : entry.attached ? "attached" : entry.status;
  const seen = entry.lastTuiUsedAt > 0 ? new Date(entry.lastTuiUsedAt).toLocaleString() : "no TUI access";
  return `${status} · ${seen}`;
}

export function useSessionHistory({ visible, focused, core, actions, onOpen, onRefreshStatus }: {
  visible: boolean;
  focused: boolean;
  core: ServiceState;
  actions: MenuActions;
  onOpen: (sessionId: string) => void;
  onRefreshStatus: () => void;
}) {
  const { colors } = useTheme();
  const terminal = useTerminalIntegration();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingDelete, setPendingDelete] = useState<SessionSummary>();
  const generation = useRef(0);

  async function load() {
    if (core !== "online") return;
    const request = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const entries = await actions.listSessions();
      if (request === generation.current) {
        const latest = entries.findIndex(entry => entry.initiator.type === "tui");
        setSessions(latest > 0 ? [entries[latest]!, ...entries.slice(0, latest), ...entries.slice(latest + 1)] : entries);
        setSelected(0);
      }
    } catch (caught) {
      if (request !== generation.current) return;
      setSessions([]);
      setSelected(0);
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (visible) void load();
    return () => { generation.current++; };
  }, [visible, core, actions]);

  const session = !loading && core === "online" ? sessions[selected] : undefined;
  useKeyboard(event => {
    if (!focused || pendingDelete || !session || event.ctrl || event.meta) return;
    if (event.name.toLowerCase() === "c") {
      setNotice(terminal.copy(session.sessionId) ? `Copied ${session.sessionId}` : "Clipboard unavailable");
    }
    if (event.name === "delete") {
      if (session.active || session.attached) {
        setError(`Cannot delete ${session.active ? "active" : "attached"} session ${session.sessionId}`);
      } else {
        setError("");
        setPendingDelete(session);
      }
    }
  });

  function pane(width: number, height: number) {
    const entries = !loading && core === "online" ? sessions : [];
    const columns = Math.max(1, width - 4);
    const latest = entries.find(entry => entry.initiator.type === "tui");
    const options = entries.map((entry, index) => {
      const tag = entry === latest ? " · Last session" : "";
      const id = truncateMiddle(entry.sessionId, Math.min(28, Math.max(1, columns - tag.length)));
      const label = `${id}${tag}`;
      const detailed = `${label} · ${sessionDetails(entry)}`;
      return { key: `session:${index}`, label: stringWidth(detailed) <= columns ? detailed : label };
    });
    options.push({ key: "refresh", label: "Refresh" });

    return (
      <>
        <text fg={colors.text.bright}>History</text>
        {loading && core === "online" ? <text fg={colors.text.secondary}>Loading sessions…</text> : null}
        {core !== "online" ? <text fg={colors.text.muted}>{core === "offline" ? "Core is offline. Open Core Server first." : "Checking Core status…"}</text> : null}
        {!loading && !error && core === "online" && entries.length === 0 ? <text fg={colors.text.muted}>No sessions.</text> : null}
        {error ? <text fg={colors.status.error} wrapMode="none" truncate>{error}</text> : null}
        {notice ? <text fg={colors.text.secondary} wrapMode="none" truncate>{notice}</text> : null}
        <MenuSelect
          options={options}
          height={Math.min(Math.max(1, height - (session ? 1 : 0)), options.length)}
          selected={Math.min(selected, options.length - 1)}
          focused={focused && !pendingDelete}
          showDescription={false}
          onSelectionChange={setSelected}
          onActivate={(index, option) => {
            if (option.key === "refresh") {
              onRefreshStatus();
              if (!loading) void load();
            } else if (entries[index]) onOpen(entries[index].sessionId);
          }}
        />
        {session ? (
          <>
            <text fg={colors.text.secondary} wrapMode="none" truncate>{session.sessionId}</text>
            <text fg={colors.text.secondary} wrapMode="none" truncate>{sessionDetails(session)}</text>
          </>
        ) : null}
      </>
    );
  }

  const dialog = pendingDelete ? (
    <MenuConfirm
      title="Delete session"
      message={`Delete ${pendingDelete.sessionId}? This removes its checkpoint data.`}
      confirmLabel="Delete"
      onConfirm={() => {
        const { sessionId } = pendingDelete;
        setPendingDelete(undefined);
        terminal.working(`Deleting ${sessionId}…`);
        void actions.deleteSession(sessionId).then(() => {
          setNotice(`Deleted ${sessionId}`);
          terminal.done(`Deleted ${sessionId}`);
          void load();
        }).catch(caught => {
          const message = caught instanceof Error ? caught.message : String(caught);
          setError(message);
          terminal.error(message);
        });
      }}
      onCancel={() => setPendingDelete(undefined)}
    />
  ) : null;

  return { pane, dialog };
}
