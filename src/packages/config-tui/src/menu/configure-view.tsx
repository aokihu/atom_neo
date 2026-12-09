import { useKeyboard } from "@opentui/react";
import { DecisionsModal, describeDecisions } from "../components/DecisionsModal";
import { ProfilesModal } from "../components/ProfilesModal";
import { ThemeModal } from "../components/ThemeModal";
import type { WizardAction, WizardMenuKey, WizardUiState } from "../wizard/wizard-reducer";
import { collectModelIds } from "../wizard-logic";
import type { WizardState } from "../wizard-logic";
import { MenuScreen } from "./menu-frame";
import type { MenuItem, MenuPreview } from "./menu-frame";

export const MENU_KEYS = ["providers", "profiles", "decisions", "theme", "gateway", "save"] as const;
export type MenuKey = (typeof MENU_KEYS)[number];

export function buildMenuItems(state: WizardState): { label: string; value: MenuKey }[] {
  const providerCount = Object.keys(state.editedProviders).length;
  return [
    { label: `Providers (${providerCount}) ›`, value: "providers" },
    { label: "Model Profiles", value: "profiles" },
    { label: "Decisions", value: "decisions" },
    { label: "Theme", value: "theme" },
    { label: "Gateway ›", value: "gateway" },
    { label: "Save", value: "save" },
  ];
}

/** Detail lines shown in the right preview for the selected Configure item. */
export function describeSelection(key: MenuKey, state: WizardState): string[] {
  switch (key) {
    case "providers": {
      const entries = Object.entries(state.editedProviders);
      if (entries.length === 0) {
        return [
          "No providers configured yet.",
          "",
          "Open Providers and use",
          "➕ Add Provider to create one",
          "(deepseek / openai / custom).",
        ];
      }
      const lines: string[] = [];
      for (const [id, edit] of entries) {
        lines.push(edit.type === "jev" ? `${id} (Jev)` : id);
        lines.push(`  models: ${edit.models.join(", ")}`);
        if (edit.type !== "jev") lines.push(`  thinking: ${edit.thinking}${edit.contextLimit ? ` · ctx ${edit.contextLimit}` : ""}`);
        lines.push("");
      }
      return lines.slice(0, -1);
    }
    case "profiles":
      return [
        "advanced:",
        `  ${state.profiles.advanced}`,
        "balanced:",
        `  ${state.profiles.balanced}`,
        "basic:",
        `  ${state.profiles.basic}`,
      ];
    case "theme":
      return [
        `Current: ${state.theme}`,
        "",
        "8 themes available.",
        "Changes apply immediately",
        "and persist on save.",
      ];
    case "decisions":
      return describeDecisions(state);
    case "gateway":
      return [
        `Port: ${state.gatewayPort}`,
        "",
        "Manage clients, browse packages,",
        "edit credentials, and view diagnostics.",
      ];
    case "save":
      return [
        "Writes:",
        "  config.json (merged)",
        "  .env (API keys only)",
        "",
        "Runtime overlay and other",
        "files stay untouched.",
      ];
  }
}

function isInline(key: string): key is "profiles" | "decisions" | "theme" {
  return key === "profiles" || key === "decisions" || key === "theme";
}

export function ConfigureView({ ui, dispatch, workspace, gateway, core, suspended, selection, onSelectionChange, onSave, onWorkspaceRequested, onBackRequested, notice, error }: {
  ui: WizardUiState;
  dispatch: (action: WizardAction) => void;
  workspace: string;
  gateway: "online" | "offline" | "unknown";
  core: "online" | "offline" | "unknown";
  suspended?: boolean;
  selection: number;
  onSelectionChange: (index: number) => void;
  onSave: () => void;
  onWorkspaceRequested: () => void;
  onBackRequested: () => void;
  notice?: string;
  error?: string;
}) {
  const editing = isInline(ui.view.kind);
  const closePane = () => {
    if (ui.view.kind === "profiles") dispatch({ type: "profiles-back" });
    if (ui.view.kind === "decisions") dispatch({ type: "decisions-back" });
    if (ui.view.kind === "theme") dispatch({ type: "theme-back" });
  };
  useKeyboard((event) => {
    if (suspended || event.ctrl || event.meta) return;
    if (!editing && event.name.toLowerCase() === "w") onWorkspaceRequested();
  });

  const items: MenuItem[] = [
    ...buildMenuItems(ui.wizard).map(item => ({
      key: item.value, label: item.label,
      detail: item.value === "gateway" ? `Port ${ui.wizard.gatewayPort}` : item.value === "theme" ? ui.wizard.theme : undefined,
    })),
    { key: "back", label: "‹ Back" },
  ];

  const preview = (item: MenuItem): MenuPreview => {
    if (item.key === "back") {
      return { title: "BACK", lines: ["Return to Home.", "", "Unsaved changes ask for confirmation."] };
    }
    return {
      title: item.label.replace(/\(.*\)|›/g, "").trim(),
      lines: describeSelection(item.key as MenuKey, ui.wizard),
    };
  };

  return (
    <MenuScreen
      title="Configure"
      workspace={workspace}
      gateway={gateway}
      core={core}
      items={items}
      preview={preview}
      suspended={suspended}
      selectedIndex={editing ? MENU_KEYS.indexOf(ui.view.kind as MenuKey) : selection}
      onSelectionChange={onSelectionChange}
      paneFocused={editing}
      renderPane={(item, width) => {
        const pane = { focused: editing && !suspended, width };
        const key = editing ? "edit" : "preview";
        const { wizard } = ui;
        if (item.key === "profiles") return (
          <ProfilesModal key={key} pane={pane} profiles={wizard.profiles} modelIds={collectModelIds(wizard.editedProviders, "llm")}
            onSubmit={profiles => dispatch({ type: "profiles-submit", profiles })} onBack={closePane} />
        );
        if (item.key === "decisions") return (
          <DecisionsModal key={key} pane={pane} state={wizard} modelIds={collectModelIds(wizard.editedProviders)}
            onSubmit={settings => dispatch({ type: "decisions-submit", settings })}
            onProviders={settings => dispatch({ type: "decisions-providers", settings })} onBack={closePane} />
        );
        if (item.key === "theme") return (
          <ThemeModal key={key} pane={pane} theme={wizard.theme}
            onSubmit={theme => dispatch({ type: "theme-submit", theme })} onBack={closePane} />
        );
      }}
      onEnterPane={key => {
        if (isInline(key) || key === "providers" || key === "gateway") dispatch({ type: "menu-select", key });
      }}
      onSelect={(key) => {
        if (key === "back") onBackRequested();
        else if (key === "save") onSave();
        else dispatch({ type: "menu-select", key: key as WizardMenuKey });
      }}
      onBack={editing ? undefined : onBackRequested}
      hint={editing ? ui.view.kind === "theme" ? "↑/↓ preview · Enter apply · Esc menu"
        : "↑/↓ fields · Enter change · Tab actions · Esc menu" : "↑/↓ move · Enter open · W workspace · Esc back"}
      notice={notice}
      error={error}
    />
  );
}
