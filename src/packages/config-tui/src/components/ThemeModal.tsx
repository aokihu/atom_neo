import { useState } from "react";
import { THEME_NAMES } from "@atom-neo/shared";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { ModalActionBar, SelectableRow, useTheme } from "@atom-neo/tui-kit";
import { Modal } from "../modal";
import { MenuScreen, usePaneHint } from "../menu/menu-frame";
import type { MenuPreview } from "../menu/menu-frame";
import type { WizardChrome } from "./WizardApp";
import { MenuSelect } from "../menu/menu-select";
import type { EditorPane } from "../menu/menu-editor-list";
import { getMenuTheme } from "../menu/menu-theme";
import { APPLY_ACTION, CANCEL_ACTION, usePaneActions } from "./ConfigForm";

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
  const { height } = useTerminalDimensions();
  const [selected, setSelected] = useState(Math.max(0, THEME_NAMES.indexOf(theme as (typeof THEME_NAMES)[number])));
  const name = THEME_NAMES[selected]!;
  const actions = [CANCEL_ACTION, APPLY_ACTION];
  const activate = (action: typeof APPLY_ACTION) => action.key === "apply" ? onSubmit(name) : onBack();
  const { actionIndex, actionKey } = usePaneActions(actions, activate);
  usePaneHint(pane?.focused ? actionIndex >= 0 ? "←/→ actions · Enter run · Tab themes · Esc back"
    : "↑/↓ preview · Enter apply · Tab actions · Esc back" : undefined);
  useKeyboard(event => {
    if (!pane?.focused || event.ctrl || event.meta) return;
    if (event.name === "escape" || (event.name === "left" && actionIndex < 0)) onBack();
    else actionKey(event);
  });

  if (pane) {
    const sample = getMenuTheme(name).colors;
    const split = pane.width >= 34;
    const listWidth = split ? Math.min(23, pane.width - 24) : pane.width;
    return (
      <>
        <box flexDirection={split ? "row" : "column"} flexGrow={1} minHeight={0} gap={split ? 1 : 0}>
          <box width={listWidth} flexDirection="column" minHeight={0}>
            <text fg={colors.text.bright} flexShrink={0}>Theme</text>
            <MenuSelect width={listWidth} height={split ? Math.min(8, Math.max(1, height - 13)) : 2}
              options={THEME_NAMES.map(item => ({ key: item, label: item === theme ? `${item} ✓` : item }))}
              selected={selected} onSelectionChange={setSelected} onActivate={index => onSubmit(THEME_NAMES[index]!)}
              focused={pane.focused && actionIndex < 0} showDescription={false} />
          </box>
          <box flexDirection="column" flexGrow={1} minWidth={0} flexShrink={0}>
            <text fg={colors.text.bright}>Preview: {name}</text>
            <text fg={colors.text.secondary}>Current: {theme}</text>
            {split ? <>
              <text fg={colors.text.secondary} wrapMode="none" truncate><span fg={sample.bg.page}>███</span> background {sample.bg.page}</text>
              <text fg={colors.text.secondary} wrapMode="none" truncate><span fg={sample.text.primary}>███</span> text {sample.text.primary}</text>
              <text fg={colors.text.secondary} wrapMode="none" truncate><span fg={sample.accent.brand}>███</span> accent {sample.accent.brand}</text>
            </> : <text fg={colors.text.secondary} wrapMode="none" truncate>
              <span fg={sample.bg.page}>██</span> Bg  <span fg={sample.text.primary}>██</span> Text  <span fg={sample.accent.brand}>██</span> Accent
            </text>}
          </box>
        </box>
        {pane.focused ? <ModalActionBar pane compact={height < 23} actions={actions}
          selectedIndex={actionIndex} onActivate={activate} /> : null}
      </>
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
