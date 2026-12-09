import { useState } from "react";
import { Modal } from "../modal";
import type { ModalAction } from "../modal";
import { FieldInput, SelectableRow, useTheme } from "@atom-neo/tui-kit";
import { useMenuChrome } from "../menu/menu-frame";
import type { EditorPane } from "../menu/menu-editor-list";
import {
  SECRET_MASK,
  beginDraft,
  maskFieldValue,
  setDraftValue,
  validateFieldValues,
} from "../gateway-instance-form";
import type { GatewayInstanceFields } from "../gateway-instance-form";
import { SecretFieldInput } from "./SecretFieldInput";
import { CANCEL_ACTION, ConfigForm } from "./ConfigForm";
import type { ConfigField } from "./ConfigForm";

const ACTIONS: ModalAction[] = [
  { key: "cancel", label: "Back", role: "cancel" },
  { key: "save", label: "Save", role: "confirm", variant: "primary" },
];

type Editing = { name: string; index: number } | null;

/**
 * manifest.config driven instance form.
 *
 * Secrets are masked everywhere: stored values are never seeded into the
 * draft, and the secret editor uses SecretFieldInput so even freshly typed
 * text is never rendered. Blank secrets mean "keep the stored value".
 */
export function GatewayInstanceForm({
  title = "INSTANCE CONFIG",
  fields,
  initialValues,
  configuredSecrets = [],
  mode,
  breadcrumb,
  error,
  onSubmit,
  onCancel,
  pane,
}: {
  title?: string;
  breadcrumb?: string;
  fields: GatewayInstanceFields;
  initialValues?: Record<string, string>;
  configuredSecrets?: readonly string[];
  mode?: "create" | "edit";
  /** Persistence error from the caller; field validation errors stay local. */
  error?: string;
  onSubmit: (values: Record<string, string>) => void;
  onCancel: () => void;
  pane?: EditorPane;
}) {
  const { colors } = useTheme();
  const { version } = useMenuChrome();
  const versionRight = version ? <text fg={colors.text.muted}>v{version}</text> : undefined;
  const displayTitle = title.startsWith("ATOM NEO") ? title : `ATOM NEO · ${title}`;
  const [draft, setDraft] = useState(() => beginDraft(fields, initialValues));
  const [selected, setSelected] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Editing>(null);
  const entries = Object.entries(fields);
  const configured = new Set(configuredSecrets);
  const editMode = mode === "edit" || (mode === undefined && configured.size > 0);

  const clearError = (name: string) => {
    setErrors((prev) => {
      if (!(name in prev)) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const openField = (name: string) => {
    const field = fields[name];
    if (!field) return;
    const index = field.enum && field.enum.length > 0
      ? Math.max(0, field.enum.indexOf(draft.values[name] ?? ""))
      : 0;
    setEditing({ name, index });
  };

  const save = () => {
    const result = validateFieldValues(fields, draft.values, { configuredSecrets: configured });
    setDraft({ values: result.values });
    if (!result.ok) {
      setErrors(result.errors);
      const first = entries.findIndex(([name]) => result.errors[name] !== undefined);
      if (first >= 0) setSelected(first);
      return;
    }
    setErrors({});
    onSubmit(result.values);
  };

  const changeField = (name: string, value: string) => {
    setDraft(previous => setDraftValue(fields, previous, name, value));
    clearError(name);
  };

  if (editing) {
    const { name } = editing;
    const field = fields[name]!;
    const current = draft.values[name] ?? "";
    const cancel = () => setEditing(null);
    const apply = (value: string) => {
      changeField(name, value);
      cancel();
    };
    const label = `${field.label}${field.required ? " *" : ""}`;
    const options = field.secret ? undefined : field.enum;
    if (options?.length) {
      return (
        <Modal open title={`ATOM NEO · ${field.label}`} breadcrumb={breadcrumb} headerRight={versionRight}
          titleTruncate width={56} onClose={cancel} listLength={options.length} selectedListIndex={editing.index}
          onListNavigate={index => setEditing({ name, index })} onListActivate={index => apply(options[index]!)}
          hint="↑/↓ select · Enter choose · Esc back">
          {options.map((option, index) => (
            <SelectableRow key={option} selected={index === editing.index} label={option}
              trailing={option === field.default ? <text fg={colors.text.muted}>  (default)</text> : undefined} />
          ))}
        </Modal>
      );
    }
    const input = field.secret ? (
      <SecretFieldInput key={name} label={label} initialValue={current} error={errors[name]}
        placeholder={configured.has(name) ? "Leave blank to keep the stored secret" : field.required ? "Required" : "(optional)"}
        onSubmit={apply} onCancel={cancel} />
    ) : (
      <FieldInput key={name} label={label} value={current} placeholder={field.required ? "Required" : "(optional)"}
        error={errors[name]} onSubmit={apply} onCancel={cancel} />
    );

    if (pane) return input;
    return (
      <Modal open title={displayTitle} breadcrumb={breadcrumb} headerRight={versionRight} titleTruncate width={64}
        interactive={false} onClose={cancel} hint="Enter apply · Esc back">
        {input}
      </Modal>
    );
  }

  if (pane) {
    const rows: ConfigField[] = entries.map(([name, field]) => {
      const value = draft.values[name] ?? "";
      const label = `${field.label}${field.required ? " *" : ""}`;
      if (!field.secret && field.enum?.length) return {
        label, value, display: value || "(not set)",
        choices: field.enum.map(option => ({ value: option })),
        onChoose: next => changeField(name, next),
      };
      const stored = field.secret && Boolean(value || configured.has(name));
      return {
        label, value: field.secret ? (stored ? `${SECRET_MASK} (configured)` : "Unset") : value || "(not set)",
        configured: stored, onEdit: () => openField(name),
      };
    });
    return (
      <ConfigForm {...pane} title={title} fields={rows}
        selected={selected} onSelectionChange={setSelected} onBack={onCancel}
        actions={[CANCEL_ACTION, { key: "save", label: "Save client", variant: "primary" }]}
        onAction={action => action.key === "save" ? save() : onCancel()}
        error={error || errors[entries[selected]?.[0] ?? ""] || Object.values(errors)[0]}
        note={rows.length ? "Reload or restart a registered client to apply." : "No configuration fields declared."} />
    );
  }

  return (
    <Modal
      open
      title={displayTitle}
      breadcrumb={breadcrumb}
      headerRight={versionRight}
      titleTruncate
      width={64}
      actions={ACTIONS}
      defaultActionKey="save"
      onClose={onCancel}
      onAction={(key) => {
        if (key === "save") save();
        else onCancel();
      }}
      listLength={entries.length}
      selectedListIndex={selected}
      onListNavigate={setSelected}
      onListActivate={(index) => {
        const entry = entries[index];
        if (entry) openField(entry[0]);
      }}
      hint={editMode
        ? "↑/↓ field · Enter edit · Tab actions · Esc cancel · blank secret keeps stored value"
        : "↑/↓ field · Enter edit · Tab actions · Esc cancel"}
    >
      <box flexDirection="column">
        {entries.length === 0 ? (
          <text fg={colors.text.muted}>No configuration fields declared.</text>
        ) : entries.map(([name, field], index) => {
          const value = draft.values[name] ?? "";
          const masked = maskFieldValue(field, value);
          const detail = masked
            || (field.secret && configured.has(name) ? `${SECRET_MASK} (configured)` : "(not set)");
          return (
            <box key={name} flexDirection="column">
              <SelectableRow
                selected={index === selected}
                label={field.label}
                labelWidth={22}
                detail={detail}
                trailing={field.required ? <text fg={colors.status.error}> *</text> : undefined}
              />
              {errors[name] ? (
                <box paddingLeft={4}>
                  <text fg={colors.status.error}>{errors[name]}</text>
                </box>
              ) : null}
            </box>
          );
        })}
        {error ? (
          <box marginTop={1}>
            <text fg={colors.status.error}>{error}</text>
          </box>
        ) : null}
      </box>
    </Modal>
  );
}
