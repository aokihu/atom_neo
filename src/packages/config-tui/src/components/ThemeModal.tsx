import { useState } from "react";
import { THEME_NAMES } from "@atom-neo/shared";
import { SelectableRow, useTheme } from "@atom-neo/tui-kit";
import { Modal } from "../modal";
import { MenuScreen } from "../menu/menu-frame";
import type { MenuPreview } from "../menu/menu-frame";
import type { WizardChrome } from "./WizardApp";
import { MenuEditorList } from "../menu/menu-editor-list";
import type { EditorPane } from "../menu/menu-editor-list";
import { getMenuTheme } from "../menu/menu-theme";

const THEME_SET = new Set<string>(THEME_NAMES);

function themePreview(previewName: string, appliedName: string): MenuPreview {
  const { colors } = getMenuTheme(previewName);
  return {
    title: "THEME PREVIEW",
    lines: [
      `Preview: ${previewName}`,
      `Current: ${appliedName}`,
      `background  ${colors.bg.page}`,
      `text        ${colors.text.primary}`,
      `accent      ${colors.accent.brand}`,
      "",
      "Enter applies to this TUI.",
      "Save persists to config.json.",
    ],
    content: (
      <box flexDirection="column">
        <text fg={colors.bg.page}>███ background</text>
        <text fg={colors.text.primary}>███ text</text>
        <text fg={colors.accent.brand}>███ accent</text>
      </box>
    ),
  };
}

export function ThemeModal({ theme, chrome, onSubmit, onBack, pane }: {
  theme: string;
  chrome?: WizardChrome;
  onSubmit: (theme: string) => void;
  onBack: () => void;
  pane?: EditorPane;
}) {
  const { colors } = useTheme();
  const [selected, setSelected] = useState(Math.max(0, THEME_NAMES.indexOf(theme as (typeof THEME_NAMES)[number])));

  if (pane) {
    const name = THEME_NAMES[selected]!;
    const sample = getMenuTheme(name).colors;
    const split = pane.width >= 43;
    const listWidth = split ? Math.min(23, pane.width - 24) : pane.width;
    return (
      <box flexDirection={split ? "row" : "column"} minHeight={0} gap={1}>
        <box width={listWidth} flexDirection="column" flexShrink={0}>
          <MenuEditorList {...pane} width={listWidth} title="Theme" height={split ? 5 : 4}
            rows={THEME_NAMES.map(item => item === theme ? `${item} · Current` : item)}
            selected={selected} onSelectionChange={setSelected} onActivate={index => onSubmit(THEME_NAMES[index]!)} />
        </box>
        <box flexDirection="column" flexGrow={1} minWidth={0}>
          <text fg={colors.text.bright}>Preview: {name}</text>
          <text fg={colors.text.secondary}>Current: {theme}</text>
          <text fg={colors.text.secondary} wrapMode="none" truncate><span fg={sample.bg.page}>███</span> background {sample.bg.page}</text>
          <text fg={colors.text.secondary} wrapMode="none" truncate><span fg={sample.text.primary}>███</span> text {sample.text.primary}</text>
          <text fg={colors.text.secondary} wrapMode="none" truncate><span fg={sample.accent.brand}>███</span> accent {sample.accent.brand}</text>
        </box>
      </box>
    );
  }

  if (chrome) {
    return (
      <MenuScreen
        title="Theme"
        breadcrumb="Home / Configure / Theme"
        workspace={chrome.workspace}
        gateway={chrome.gateway}
        core={chrome.core}
        initialSelection={Math.max(0, THEME_NAMES.indexOf(theme as (typeof THEME_NAMES)[number]))}
        items={THEME_NAMES.map(name => ({ key: name, label: name, detail: name === theme ? "current" : undefined }))}
        preview={item => themePreview(item.key, theme)}
        onSelect={key => {
          if (THEME_SET.has(key)) onSubmit(key);
        }}
        onBack={onBack}
        hint="↑/↓ move · Enter apply · Esc back"
      />
    );
  }

  return (
    <Modal
      open
      title="THEME"
      width={48}
      onClose={onBack}
      listLength={THEME_NAMES.length}
      selectedListIndex={selected}
      onListNavigate={setSelected}
      onListActivate={(i) => onSubmit(THEME_NAMES[i]!)}
      hint="↑/↓ select · Enter choose · Esc back"
    >
      <box flexDirection="column">
        {THEME_NAMES.map((name, index) => (
          <SelectableRow
            key={name}
            selected={index === selected}
            label={name}
            trailing={name === theme ? <text fg={colors.text.muted}>  (current)</text> : undefined}
          />
        ))}
      </box>
    </Modal>
  );
}
