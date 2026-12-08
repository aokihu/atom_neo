import { useEffect, useRef, useState } from "react";
import type { ScrollBoxRenderable } from "@opentui/core";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { FieldInput, ModalActionBar, useTheme } from "@atom-neo/tui-kit";
import type { ModalAction } from "@atom-neo/tui-kit";
import { inferProviderProtocol, THINKING_MODES } from "@atom-neo/shared";
import { redactDiagnosticText, sanitizeBaseUrl } from "../menu/config-diff";
import { MenuEditorList } from "../menu/menu-editor-list";
import { addModel, isDecisionEndpoint, parseContextLimit, removeModelAt } from "../wizard-logic";
import type { PendingEdit } from "../wizard/wizard-edit";
import { SecretFieldInput } from "./SecretFieldInput";
import { ProviderFieldRow } from "./ProviderFieldRow";

type Field = "models" | "model" | "endpoint" | "context" | "env" | "key";

const CANCEL: ModalAction = { key: "cancel", label: "Cancel", role: "cancel" };
const APPLY: ModalAction = { key: "apply", label: "Apply", variant: "primary" };
const REMOVE: ModalAction = { key: "remove", label: "Remove…", variant: "danger" };
const CONFIRM_REMOVE: ModalAction = { key: "confirm-remove", label: "Remove", role: "destructive" };

export function ProviderEditor({ pending, width, removal, onApply, onCancel }: {
  pending: PendingEdit;
  width: number;
  removal?: { issues: string[]; onConfirm: () => void };
  onApply: (pending: PendingEdit) => boolean;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  const [edit, setEdit] = useState(pending.edit);
  const [field, setField] = useState<Field>();
  const [selected, setSelected] = useState(0);
  const [modelIndex, setModelIndex] = useState(0);
  const [error, setError] = useState("");
  const [actionIndex, setActionIndex] = useState(-1);
  const [removing, setRemoving] = useState(false);
  const scroll = useRef<ScrollBoxRenderable>(null);
  const { height } = useTerminalDimensions();
  const jev = edit.type === "jev";
  const localOllama = pending.id === "ollama" && /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\/v1\/?$/i.test(edit.baseUrl ?? "");
  const actions = removing
    ? removal?.issues.length ? [CANCEL] : [CANCEL, CONFIRM_REMOVE]
    : removal ? [REMOVE, CANCEL, APPLY] : [CANCEL, APPLY];
  const switchField = (next?: Field) => { setError(""); setField(next); };

  const fields = [
    { label: "Type", value: jev ? "Jev" : "LLM", activate: () => setEdit({ ...edit, type: jev ? "llm" as const : "jev" as const }) },
    { label: "Models", value: edit.models.join(", ") || "Unset", activate: () => { setModelIndex(0); switchField("models"); } },
    { label: jev ? "Decisions endpoint" : "Base URL", value: edit.baseUrl ? redactDiagnosticText(sanitizeBaseUrl(edit.baseUrl)) : "Default",
      activate: () => switchField("endpoint") },
    ...(!jev ? [
      { label: "Thinking", value: edit.thinking, activate: () => {
        const next = (THINKING_MODES.indexOf(edit.thinking) + 1) % THINKING_MODES.length;
        setEdit({ ...edit, thinking: THINKING_MODES[next]! });
      } },
      { label: "Context tokens", value: String(edit.contextLimit ?? "Default"), activate: () => switchField("context") },
    ] : []),
    { label: "Environment", value: edit.apiKeyEnv || "Unset", activate: () => switchField("env") },
    { label: "API Key", value: edit.apiKey ? "Configured" : localOllama ? "Optional" : "Unset",
      configured: Boolean(edit.apiKey), activate: () => switchField("key") },
  ];

  function apply() {
    if (!edit.models.length) { setError("Add at least one model"); return; }
    const protocol = inferProviderProtocol(pending.id, edit);
    if (jev && !isDecisionEndpoint(edit.baseUrl)) { setError("Enter a full HTTP(S) Decisions endpoint"); return; }
    if (!jev && protocol === "openai-compatible" && !isDecisionEndpoint(edit.baseUrl)) {
      setError("Enter a full HTTP(S) Base URL for this provider");
      return;
    }
    if (pending.isNew && !localOllama && !edit.apiKey) { setError("API Key is required"); return; }
    if (edit.apiKey && !edit.apiKeyEnv) { setError("Environment variable is required"); return; }
    if (!onApply({ ...pending, edit })) setError("Keep at least one LLM for the conversation profiles");
  }

  function activate(action: ModalAction) {
    setError("");
    if (action.key === "apply") apply();
    else if (action.key === "remove") {
      setRemoving(true);
      setActionIndex(0);
    } else if (action.key === "confirm-remove") {
      if (removal && !removal.issues.length) removal.onConfirm();
    } else if (removing) {
      setRemoving(false);
      setActionIndex(0);
    } else onCancel();
  }

  useEffect(() => {
    if (!field && !removing) scroll.current?.scrollChildIntoView(`provider-field-${selected}`);
  }, [selected, field, removing, width, height]);

  useKeyboard(event => {
    if (event.ctrl || event.meta) return;
    const { name } = event;
    if (field === "models") {
      if (name === "escape" || name === "left") switchField();
      if ((name === "d" || name === "delete") && modelIndex < edit.models.length) {
        setEdit(previous => ({ ...previous, models: removeModelAt(previous.models, modelIndex) }));
        setModelIndex(Math.max(0, Math.min(modelIndex, edit.models.length - 2)));
      }
      return;
    }
    if (field) return;
    if (name === "escape") { activate(CANCEL); return; }
    if (actionIndex >= 0) {
      if (name === "return" || name === "enter") activate(actions[actionIndex]!);
      else if (!removing && (name === "tab" || name === "up")) setActionIndex(-1);
      else if (name === "left" || name === "right" || name === "tab") {
        const delta = name === "left" || event.shift ? -1 : 1;
        setActionIndex((actionIndex + delta + actions.length) % actions.length);
      }
      return;
    }
    if (name === "tab") setActionIndex(actions.length - 1);
    if (name === "left") onCancel();
    if (name === "up" || name === "down") {
      const delta = (name === "up" ? -1 : 1) * (event.shift ? 5 : 1);
      setSelected((selected + delta + fields.length) % fields.length);
    }
    if (name === "return" || name === "enter") { setError(""); fields[selected]?.activate(); }
  });

  if (field === "models") return (
    <>
      <MenuEditorList focused width={width} title="Models"
        rows={[...edit.models, "Add model", "Back to fields"]}
        height={Math.min(8, edit.models.length + 2)}
        selected={modelIndex} onSelectionChange={setModelIndex} onActivate={index => {
          if (index === edit.models.length) switchField("model");
          else if (index > edit.models.length) switchField();
        }} />
      <text fg={colors.text.muted}>D / Del remove selected model</text>
    </>
  );

  if (field === "key") return (
    <>
      <text fg={colors.text.secondary}>Environment variable: {edit.apiKeyEnv || "(unset)"}</text>
      <SecretFieldInput label="API Key" placeholder={edit.apiKey ? "Leave blank to keep the stored key" : localOllama ? "Optional" : "Required"}
        onSubmit={value => {
          if (value) setEdit(previous => ({ ...previous, apiKey: value }));
          switchField();
        }}
        onCancel={() => switchField()} />
    </>
  );

  if (field) {
    const label = field === "model" ? "Model name" : field === "context" ? "Context tokens"
      : field === "env" ? "Env Variable" : jev ? "Decisions endpoint (full URL)" : "Base URL";
    const value = field === "context" ? String(edit.contextLimit ?? "")
      : field === "env" ? edit.apiKeyEnv : field === "endpoint" ? edit.baseUrl ?? "" : "";
    return (
      <FieldInput key={field} label={label} value={value} error={error}
        onSubmit={input => {
          const text = input.trim();
          if (field === "model") {
            if (!text) { setError("Model name is required"); return; }
            setEdit(previous => ({ ...previous, models: addModel(previous.models, text) }));
          } else if (field === "context") {
            const contextLimit = parseContextLimit(text);
            if (text && contextLimit === undefined) { setError("Context limit must be a positive integer"); return; }
            setEdit(previous => ({ ...previous, contextLimit }));
          } else if (field === "env") {
            if ((!localOllama || text) && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(text)) {
              setError("Enter a valid environment variable name");
              return;
            }
            setEdit(previous => ({ ...previous, apiKeyEnv: text }));
          } else {
            if ((jev || text) && !isDecisionEndpoint(text)) { setError("Enter a full HTTP(S) endpoint"); return; }
            setEdit(previous => ({ ...previous, baseUrl: text || undefined }));
          }
          switchField(field === "model" ? "models" : undefined);
        }}
        onCancel={() => switchField(field === "model" ? "models" : undefined)} />
    );
  }

  return (
    <>
      <text fg={colors.text.bright} wrapMode="none" truncate flexShrink={0}>
        {removing ? `Remove ${pending.id}?` : pending.id}
      </text>
      <scrollbox key={removing ? "confirmation" : "fields"} ref={scroll} flexGrow={1} minHeight={1} scrollY>
        {removing ? (
          removal?.issues.length
            ? removal.issues.map(issue => <text key={issue} fg={colors.status.warning}>{issue}</text>)
            : <text fg={colors.text.secondary}>Remove from the Configure draft. Save to write the change. Stored credentials are kept.</text>
        ) : fields.map((item, index) => (
          <ProviderFieldRow id={`provider-field-${index}`} key={item.label} {...item} width={width}
            active={selected === index && actionIndex < 0}
            onPress={() => { setError(""); setSelected(index); setActionIndex(-1); item.activate(); }} />
        ))}
      </scrollbox>
      {error ? <text fg={colors.status.error} flexShrink={0}>{error}</text> : null}
      <ModalActionBar pane compact={height < 21} actions={actions} selectedIndex={actionIndex} onActivate={activate} />
    </>
  );
}
