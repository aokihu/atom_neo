import { useEffect, useRef, useState } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { ModalActionBar, Spinner, useTheme } from "@atom-neo/tui-kit";
import type { ModalAction } from "@atom-neo/tui-kit";
import type { GatewayCatalogActions, GatewayCatalogClient } from "../gateway-status";
import { MenuSelect } from "../menu/menu-select";
import { usePaneHint } from "../menu/menu-frame";
import { CANCEL_ACTION, usePaneActions } from "./ConfigForm";

export function GatewayClientCatalog({ catalog, onInstalled, onBack }: {
  catalog: GatewayCatalogActions;
  onInstalled: (notice: string) => void;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  const { height } = useTerminalDimensions();
  const [clients, setClients] = useState<GatewayCatalogClient[]>();
  const [loadError, setLoadError] = useState("");
  const [installError, setInstallError] = useState("");
  const [selected, setSelected] = useState(0);
  const [request, setRequest] = useState(0);
  const [busy, setBusy] = useState(false);
  const installing = useRef(false);

  useEffect(() => {
    let current = true;
    void catalog.list().then(entries => {
      if (current) setClients(entries);
    }).catch(error => {
      if (!current) return;
      setLoadError(error instanceof Error ? error.message : String(error));
      setClients([]);
    });
    return () => { current = false; };
  }, [catalog, request]);

  async function install(client: GatewayCatalogClient) {
    if (installing.current) return;
    installing.current = true;
    setBusy(true);
    setInstallError("");
    try {
      onInstalled(await catalog.install(client.id, client.version));
    } catch (error) {
      setInstallError(error instanceof Error ? error.message : String(error));
    } finally {
      installing.current = false;
      setBusy(false);
    }
  }

  const options = [
    ...(clients ?? []).map(client => ({ key: `client:${client.id}@${client.version}`, label: `${client.name} · ${client.version}` })),
    ...(clients?.length === 0 ? [{ key: "retry", label: "Retry" }] : []),
  ];
  const retry = () => {
    setClients(undefined);
    setLoadError("");
    setSelected(0);
    setRequest(value => value + 1);
  };
  const action: ModalAction = clients?.length === 0
    ? { key: "retry", label: "Retry", variant: "primary" }
    : { key: "install", label: catalog.simulated ? "Simulate install" : "Install",
      variant: "primary", disabled: !clients?.[selected] || busy };
  const actions = [{ ...CANCEL_ACTION, disabled: busy }, action];
  const activate = (item: ModalAction) => {
    if (installing.current || item.disabled) return;
    if (item.key === "cancel") onBack();
    else if (item.key === "retry") retry();
    else if (clients?.[selected]) void install(clients[selected]);
  };
  const { actionIndex, actionKey } = usePaneActions(actions, activate);
  usePaneHint(actionIndex >= 0 ? "←/→ actions · Enter run · Tab clients · Esc back"
    : `↑/↓ select · Enter ${catalog.simulated ? "simulate" : "install"} · Tab actions · Esc back`);
  useKeyboard(event => {
    if (installing.current || event.ctrl || event.meta) return;
    if (event.name === "escape") onBack();
    else actionKey(event);
  });

  return (
      <box flexDirection="column" flexGrow={1} minHeight={0}>
        <text fg={colors.text.bright}>Install client package</text>
        {catalog.simulated ? <text fg={colors.text.muted}>Mock catalog · installs are simulated</text> : null}
        {clients === undefined ? <Spinner label="Loading client catalog…" /> : null}
        {clients?.length === 0 && !loadError ? <text fg={colors.text.muted}>No client packages available.</text> : null}
        {loadError || installError ? <text fg={colors.status.error}>{loadError || installError}</text> : null}
        {busy ? <Spinner label={catalog.simulated ? "Simulating install…" : "Installing package…"} /> : null}
        {options.length ? <MenuSelect
          options={options}
          height={Math.max(1, Math.min(8, height - 15, options.length))}
          selected={selected}
          onSelectionChange={setSelected}
          onActivate={(index, option) => {
            if (option.key === "retry") retry();
            else if (clients?.[index]) void install(clients[index]);
          }}
          focused={!busy && clients !== undefined && actionIndex < 0}
          showDescription={false}
        /> : null}
        <box flexGrow={1} />
        <ModalActionBar pane compact={height < 23} actions={actions}
          selectedIndex={actionIndex} onActivate={activate} />
      </box>
  );
}
