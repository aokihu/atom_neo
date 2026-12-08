import { useEffect, useRef, useState } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { Spinner, useTheme } from "@atom-neo/tui-kit";
import type { GatewayCatalogActions, GatewayCatalogClient } from "../gateway-status";
import { MenuSelect } from "../menu/menu-select";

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
  useKeyboard(event => { if (!installing.current && event.name === "escape") onBack(); });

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
    { key: "back", label: "‹ Back" },
  ];

  return (
      <box flexDirection="column">
        <text fg={colors.text.bright}>Install client package</text>
        {catalog.simulated ? <text fg={colors.text.muted}>Mock catalog · installs are simulated</text> : null}
        {clients === undefined ? <Spinner label="Loading client catalog…" /> : null}
        {clients?.length === 0 && !loadError ? <text fg={colors.text.muted}>No client packages available.</text> : null}
        {loadError || installError ? <text fg={colors.status.error}>{loadError || installError}</text> : null}
        {busy ? <Spinner label={catalog.simulated ? "Simulating install…" : "Installing package…"} /> : null}
        <MenuSelect
          options={options}
          height={Math.max(1, Math.min(8, height - 10, options.length))}
          selected={selected}
          onSelectionChange={setSelected}
          onActivate={(index, option) => {
            if (option.key === "back") onBack();
            else if (option.key === "retry") {
              setClients(undefined);
              setLoadError("");
              setSelected(0);
              setRequest(value => value + 1);
            } else if (clients?.[index]) void install(clients[index]);
          }}
          focused={!busy && clients !== undefined}
          showDescription={false}
        />
      </box>
  );
}
