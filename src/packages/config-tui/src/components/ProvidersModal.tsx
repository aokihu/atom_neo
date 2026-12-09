import { useState } from "react";
import { useTerminalDimensions } from "@opentui/react";
import { Modal } from "../modal";
import { FieldInput, SelectableRow, useTheme } from "@atom-neo/tui-kit";
import { useMenuChrome } from "../menu/menu-frame";
import { OPENROUTER_JEV } from "../wizard-logic";
import { MenuScreen } from "../menu/menu-frame";
import { sanitizeBaseUrl } from "../menu/config-diff";
import type { MenuPreview } from "../menu/menu-frame";
import type { WizardChrome } from "./WizardApp";
import type { WizardState } from "../wizard-logic";
import { beginEdit, beginNewProvider, providerRemovalIssues } from "../wizard/wizard-edit";
import type { PendingEdit } from "../wizard/wizard-edit";
import { ProviderEditor } from "./ProviderEditor";
import { ProviderFieldRow } from "./ProviderFieldRow";
import { ProviderPresets } from "./ProviderPresets";
import { PROVIDER_PRESETS } from "../wizard/provider-presets";
import { MenuScroll } from "../menu/menu-scroll";

export function ProvidersModal({ state, allowJev, chrome, onSelect, onAdd, onApply, onRemove, onBack }: {
  state: WizardState;
  allowJev: boolean;
  chrome?: WizardChrome;
  onSelect: (id: string) => void;
  onAdd: (id: string) => void;
  onApply?: (edit: PendingEdit) => boolean;
  onRemove?: (id: string) => void;
  onBack: () => void;
}) {
  if (chrome && onApply) return (
    <ProviderManager state={state} allowJev={allowJev} chrome={chrome} onApply={onApply} onRemove={onRemove} onBack={onBack} />
  );
  return <ProviderWizardList state={state} allowJev={allowJev} chrome={chrome} onSelect={onSelect} onAdd={onAdd} onBack={onBack} />;
}

function ProviderManager({ state, allowJev, chrome, onApply, onRemove, onBack }: {
  state: WizardState;
  allowJev: boolean;
  chrome: WizardChrome;
  onApply: (edit: PendingEdit) => boolean;
  onRemove?: (id: string) => void;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  const { width: terminalWidth } = useTerminalDimensions();
  const [adding, setAdding] = useState<"presets" | "custom">();
  const [pending, setPending] = useState<PendingEdit>();
  const [selected, setSelected] = useState(0);
  const [idError, setIdError] = useState("");
  const configured = Object.keys(state.editedProviders);
  const choices = PROVIDER_PRESETS.filter(choice => (allowJev || choice.id !== OPENROUTER_JEV) && !configured.includes(choice.id));
  const items = [
    ...configured.map(id => ({ key: id, label: id })),
    { key: "__add__", label: "+ Add Provider" },
    { key: "__back__", label: "‹ Back" },
  ];
  const editing = Boolean(adding || pending);

  const open = (key: string) => {
    if (key === "__back__") onBack();
    else if (key === "__add__") setAdding("presets");
    else setPending(beginEdit(state, key).pending ?? undefined);
  };

  const startNew = (id: string, preset?: (typeof PROVIDER_PRESETS)[number]["preset"]) => {
    setAdding(undefined);
    setPending(beginNewProvider(state, id, preset).pending);
  };

  const preview = (key: string): MenuPreview => key === "__back__"
    ? { title: "Back", lines: ["Return to Configure."] }
    : { title: "Add Provider", lines: ["Choose a preset or a custom endpoint."] };

  return (
    <MenuScreen title={adding ? "Configure / Add Provider" : "Configure / Providers & Models"}
      workspace={chrome.workspace} gateway={chrome.gateway} core={chrome.core} height={24}
      items={items} preview={item => preview(item.key)} selectedIndex={selected}
      onSelectionChange={setSelected} paneFocused={editing} suspended={editing || chrome.suspended}
      mouseNavigation navTitle="Providers"
      onEnterPane={key => { if (key !== "__back__") open(key); }} onSelect={open} onBack={onBack}
      hint={adding === "custom" ? "Enter confirm · Esc presets" : editing && terminalWidth < 64 ? "↑↓ · Enter · Tab · Esc"
        : adding ? "↑/↓ choose · Enter open · Tab actions · Esc back"
        : pending ? "↑/↓ fields · Enter edit · Tab actions · ←/→ buttons · Esc back" : "↑/↓ move · Enter open · Esc back"}
      renderPane={(item, width) => {
        if (adding === "presets") return (
          <ProviderPresets choices={choices} width={width} onCancel={() => setAdding(undefined)}
            onChoose={index => {
              const choice = choices[index];
              if (!choice) return;
              if (choice.preset) startNew(choice.id, choice.preset);
              else { setIdError(""); setAdding("custom"); }
            }} />
        );
        if (adding === "custom") return (
          <FieldInput label="Provider ID" value="" placeholder="e.g. volengine" error={idError}
            onCancel={() => setAdding("presets")}
            onSubmit={id => {
              if (!/^[A-Za-z0-9][\w.-]*$/.test(id) || Object.hasOwn(Object.prototype, id)) {
                setIdError("Use letters, digits, periods, dashes or underscores.");
              } else if (configured.includes(id)) setIdError("Provider ID already exists.");
              else startNew(id, { protocol: "openai-compatible", apiKeyEnv: "", models: [] });
            }} />
        );
        if (pending) return (
          <ProviderEditor pending={pending} width={width} focused={!chrome.suspended}
            removal={!pending.isNew && onRemove ? {
              issues: providerRemovalIssues(state, pending.id),
              onConfirm: () => {
                onRemove(pending.id);
                setPending(undefined);
                setSelected(Math.max(0, Math.min(selected, configured.length - 2)));
              },
            } : undefined}
            onCancel={() => {
              setPending(undefined);
              if (pending.isNew) setAdding("presets");
            }}
            onApply={value => {
              if (!onApply(value)) return false;
              setSelected(configured.includes(value.id) ? configured.indexOf(value.id) : configured.length);
              setPending(undefined);
              return true;
            }} />
        );
        if (!configured.includes(item.key)) return;
        const edit = state.editedProviders[item.key]!;
        const apiKey = state.envKeys[edit.apiKeyEnv] ?? edit.apiKey;
        return (
          <MenuScroll flexGrow={1}>
            <text fg={colors.text.bright}>{item.key}</text>
            <ProviderFieldRow width={width} label="Type" value={edit.type === "jev" ? "Jev" : "LLM"} />
            <ProviderFieldRow width={width} label="Models" value={edit.models.join(", ") || "Unset"} />
            <ProviderFieldRow width={width} label="API Key" value={apiKey ? "Configured" : "Unset"} configured={Boolean(apiKey)} />
            <ProviderFieldRow width={width} label={edit.type === "jev" ? "Endpoint" : "Base URL"}
              value={edit.baseUrl ? sanitizeBaseUrl(edit.baseUrl) : "Default"} />
          </MenuScroll>
        );
      }}
    />
  );
}

function ProviderWizardList({ state, allowJev, chrome, onSelect, onAdd, onBack }: {
  state: WizardState;
  allowJev: boolean;
  chrome?: WizardChrome;
  onSelect: (id: string) => void;
  onAdd: (id: string) => void;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  const { version } = useMenuChrome();
  const versionRight = version ? <text fg={colors.text.muted}>v{version}</text> : undefined;
  const [adding, setAdding] = useState(false);
  const [newId, setNewId] = useState("");
  const [selected, setSelected] = useState(0);
  const configured = Object.keys(state.editedProviders);
  const items = configured.length > 0 ? [...configured] : ["deepseek", "openai", "custom"];
  if (allowJev && !configured.includes(OPENROUTER_JEV)) items.push(OPENROUTER_JEV);
  items.push("__add__", "__back__");

  const label = (v: string) => {
    if (v === "__add__") return "➕ Add Provider";
    if (v === "__back__") return "‹ Back";
    if (v === OPENROUTER_JEV && !configured.includes(v)) return "Add OpenRouter Jev";
    return v;
  };

  const activate = (value: string) => {
    if (value === "__add__") setAdding(true);
    else if (value === "__back__") onBack();
    else onSelect(value);
  };

  const closeAdd = () => { setAdding(false); setNewId(""); };

  const addForm = adding ? (
    <Modal
      open
      title="ATOM NEO · ADD PROVIDER"
      breadcrumb={chrome ? "Home / Configure / Providers & Models" : undefined}
      headerRight={versionRight}
      titleTruncate
      width={56}
      interactive={false}
      onClose={closeAdd}
      hint="Enter confirm · Esc cancel"
    >
      <FieldInput
        label="Provider ID"
        value={newId}
        placeholder="e.g. volengine"
        onSubmit={(id) => {
          if (!id) return;
          const exists = configured.includes(id) || (allowJev && id === OPENROUTER_JEV);
          closeAdd();
          if (exists) onSelect(id);
          else onAdd(id);
        }}
        onCancel={closeAdd}
      />
    </Modal>
  ) : null;

  return (
    <>
      <Modal
        open
        title="ATOM NEO · PROVIDERS"
        breadcrumb={chrome ? "Home / Configure / Providers & Models" : undefined}
        headerRight={versionRight}
        titleTruncate
        width={52}
        onClose={onBack}
        listLength={items.length}
        selectedListIndex={selected}
        onListNavigate={setSelected}
        onListActivate={(i) => activate(items[i]!)}
        hint="↑/↓ select · Enter edit · Esc back"
      >
        <box flexDirection="column">
          {items.map((value, index) => (
            <SelectableRow key={value} selected={index === selected} label={label(value)} />
          ))}
        </box>
      </Modal>
      {addForm}
    </>
  );
}
