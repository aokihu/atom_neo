import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { stringWidth } from "@atom-neo/shared";
import { FieldInput, Modal, Spinner, useTerminalIntegration, useTheme } from "@atom-neo/tui-kit";
import type { ModalAction, ModalProps } from "@atom-neo/tui-kit";
import { SecretFieldInput } from "../components/SecretFieldInput";
import { MenuScroll } from "./menu-scroll";
import { MenuSelect } from "./menu-select";

const MENU_WIDTH = 96;
const MENU_HEIGHT = 20;
export const MENU_READER_HEIGHT = 28;
const ELLIPSIS = "…";
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Width inside Modal border + panel paddingX; shared by title, breadcrumb and workspace. */
export function menuContentWidth(screenWidth: number): number {
  return Math.min(MENU_WIDTH, Math.max(20, screenWidth - 4)) - 4;
}

function graphemes(text: string): string[] {
  return [...segmenter.segment(text)].map(part => part.segment);
}

export function truncateByWidth(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  if (stringWidth(text) <= maxWidth) return text;
  if (maxWidth <= 1) return ELLIPSIS;
  let result = "";
  let width = 0;
  for (const char of graphemes(text)) {
    const next = stringWidth(char);
    if (width + next > maxWidth - 1) break;
    result += char;
    width += next;
  }
  return `${result}${ELLIPSIS}`;
}

export function truncateMiddle(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  if (stringWidth(text) <= maxWidth) return text;
  if (maxWidth <= 1) return ELLIPSIS;
  const chars = graphemes(text);
  const budget = maxWidth - 1;
  const leftTarget = Math.ceil(budget / 2);
  let left = "";
  let leftWidth = 0;
  for (const char of chars) {
    const next = stringWidth(char);
    if (leftWidth + next > leftTarget) break;
    left += char;
    leftWidth += next;
  }
  let right = "";
  let rightWidth = 0;
  for (let index = chars.length - 1; index >= 0; index--) {
    const next = stringWidth(chars[index]!);
    if (leftWidth + rightWidth + next > budget) break;
    right = chars[index]! + right;
    rightWidth += next;
  }
  return `${left}${ELLIPSIS}${right}`;
}

export type MenuItem = {
  key: string;
  label: string;
  detail?: string;
};

export type MenuPreview = {
  title: string;
  lines: string[];
  content?: ReactNode;
};

const SPLIT_MIN_WIDTH = 80;
const NAV_WIDTH = 34;

function defaultPreview(item: MenuItem): MenuPreview {
  return {
    title: item.label.replace(/[›‹]\s*/g, "").trim(),
    lines: item.detail ? [item.detail] : [],
  };
}

function MenuPreviewPane({ preview, width }: { preview: MenuPreview; width: number }) {
  const { colors } = useTheme();
  return (
    <box flexDirection="column">
      <text fg={colors.text.bright} wrapMode="none" truncate>{truncateByWidth(preview.title, width)}</text>
      <box marginTop={1} flexDirection="column">
        {preview.lines.map((line, index) => (
          <text key={index} fg={colors.text.muted} wrapMode="none" truncate>
            {truncateByWidth(line || " ", width)}
          </text>
        ))}
        {preview.content ? <box marginTop={1}>{preview.content}</box> : null}
      </box>
    </box>
  );
}

type MenuChrome = { version?: string; breadcrumb?: string; workspace?: string };
const MenuChromeContext = createContext<MenuChrome>({});
const PaneHintContext = createContext<((hint?: string) => void) | undefined>(undefined);

export function usePaneHint(hint?: string) {
  const setHint = useContext(PaneHintContext);
  useEffect(() => {
    if (hint === undefined || !setHint) return;
    setHint(hint);
    return () => setHint(undefined);
  }, [hint, setHint]);
}

export function MenuChromeProvider({ version, breadcrumb, workspace, children }: MenuChrome & { children: ReactNode }) {
  return <MenuChromeContext.Provider value={{ version, breadcrumb, workspace }}>{children}</MenuChromeContext.Provider>;
}

export function useMenuChrome(): MenuChrome {
  return useContext(MenuChromeContext);
}

export type ServiceState = "online" | "offline" | "unknown";

export function ServiceStatus({ gateway, core }: { gateway?: ServiceState; core?: ServiceState }) {
  const { colors } = useTheme();
  const status = (value: ServiceState) => value === "online"
    ? colors.status.success : value === "offline" ? colors.status.warning : colors.text.muted;
  return (
    <box flexDirection="row" gap={2} flexShrink={0}>
      {gateway ? <text fg={colors.text.secondary} wrapMode="none">Gateway: <span fg={status(gateway)}>{gateway}</span></text> : null}
      {core ? <text fg={colors.text.secondary} wrapMode="none">Core: <span fg={status(core)}>{core}</span></text> : null}
    </box>
  );
}

export function MenuPage({ title, workspace, breadcrumb, hint, children, height = MENU_HEIGHT, ...props }: Omit<ModalProps, "open"> & {
  title: string;
  workspace?: string;
}) {
  const { colors } = useTheme();
  const { version, breadcrumb: inherited, workspace: currentWorkspace } = useMenuChrome();
  const { width } = useTerminalDimensions();
  const columns = menuContentWidth(width);
  const versionText = version ? `v${version}` : "";
  const available = columns - (versionText ? stringWidth(versionText) + 1 : 0);
  const fullTitle = `ATOM NEO / ${title}`;
  const shortTitle = `ATOM NEO / ${title.split(" / ").at(-1)}`;
  const context = breadcrumb ?? inherited;
  const path = workspace ?? currentWorkspace;
  const commands = hint?.split(" · ") ?? [];
  while (commands.length > 2 && stringWidth(commands.join(" · ")) > columns) commands.splice(-2, 1);

  return (
    <Modal
      {...props}
      open
      chrome="page"
      title={truncateByWidth(stringWidth(fullTitle) <= available ? fullTitle : shortTitle, available)}
      headerRight={version ? <text fg={colors.text.muted}>{versionText}</text> : undefined}
      titleTruncate
      width={MENU_WIDTH}
      height={height}
      titlePadding={0}
      contentPaddingX={0}
      hint={hint && truncateMiddle(commands.join(" · "), columns)}
      hintTruncate
    >
      {context ? <text fg={colors.text.muted} wrapMode="none" flexShrink={0}>{truncateByWidth(context, columns)}</text> : null}
      {path !== undefined ? (
        <text fg={colors.text.secondary} wrapMode="none" flexShrink={0}>
          {`workspace: ${truncateMiddle(path, columns - stringWidth("workspace: "))}`}
        </text>
      ) : null}
      <box height={1} flexShrink={0} border={["bottom"]} borderColor={colors.border.default} />
      {children}
    </Modal>
  );
}

/** Shared page with one active keyboard pane and a responsive navigation column. */
export function MenuScreen({
  title, workspace, gateway, core, items, onSelect, onBack, onDelete, onSelectionChange, hint,
  error, notice, suspended = false, preview, breadcrumb, initialSelection = 0, selectedIndex,
  paneFocused = false, renderPane, onEnterPane, mouseNavigation = false,
  height: pageHeight = MENU_HEIGHT, navTitle, children,
}: {
  title: string;
  workspace: string;
  gateway?: ServiceState;
  core?: ServiceState;
  items: MenuItem[];
  onSelect: (key: string) => void;
  onBack?: () => void;
  onDelete?: () => void;
  onSelectionChange?: (index: number) => void;
  hint: string;
  error?: string;
  notice?: string;
  suspended?: boolean;
  preview?: (item: MenuItem) => MenuPreview;
  breadcrumb?: string;
  initialSelection?: number;
  selectedIndex?: number;
  paneFocused?: boolean;
  renderPane?: (item: MenuItem, width: number) => ReactNode;
  onEnterPane?: (key: string) => void;
  mouseNavigation?: boolean;
  height?: number;
  navTitle?: string;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const { width, height } = useTerminalDimensions();
  const [selected, setSelected] = useState(initialSelection);
  const [paneHint, setPaneHint] = useState<string>();
  const bounded = Math.max(0, Math.min(selectedIndex ?? selected, items.length - 1));
  const split = width >= SPLIT_MIN_WIDTH;
  const contentWidth = menuContentWidth(width);
  const selectedItem = items[bounded];
  const previewWidth = split ? contentWidth - NAV_WIDTH - 3 : contentWidth;
  const selectedPreview = selectedItem ? preview?.(selectedItem) ?? defaultPreview(selectedItem) : undefined;
  const selectWidth = split ? NAV_WIDTH - 2 : contentWidth;
  const navRows = Math.min(pageHeight, height - 2) - (navTitle ? 11 : 10);
  const selectHeight = Math.max(1, Math.min(items.length, navRows));
  const labelMax = Math.max(1, selectWidth - 4);
  const selectOptions = items.map(item => ({
    key: item.key,
    label: truncateByWidth(
      width >= 64 && !split && item.detail?.trim() ? `${item.label} · ${item.detail}` : item.label,
      labelMax,
    ),
  }));
  const leftActive = !suspended && !paneFocused;
  const useMouseRows = mouseNavigation && split && items.length <= selectHeight;
  const customPane = selectedItem && renderPane?.(selectedItem, previewWidth);

  const select = (index: number) => {
    setSelected(index);
    onSelectionChange?.(index);
  };

  useEffect(() => { setSelected(initialSelection); }, [title, initialSelection]);

  useKeyboard(event => {
    if (suspended || event.ctrl || event.meta) return;
    if (event.name === "delete") onDelete?.();
    if (!leftActive || !selectedItem) return;
    if (event.name === "right") onEnterPane?.(selectedItem.key);
    if (!useMouseRows) return;
    if (event.name === "up" || event.name === "down") {
      const delta = event.name === "up" ? -1 : 1;
      select((bounded + delta + items.length) % items.length);
    } else if (event.name === "return" || event.name === "enter") {
      onSelect(selectedItem.key);
    }
  });

  return (
    <MenuPage title={title} workspace={workspace} breadcrumb={breadcrumb} height={pageHeight}
      interactive={!suspended} onClose={onBack} hint={paneFocused && paneHint ? paneHint : hint}>
      <ServiceStatus gateway={gateway} core={core} />
      {error ? <text fg={colors.status.error} wrapMode="word" flexShrink={0}>{error}</text> : null}
      {notice ? <text fg={colors.status.success} wrapMode="none" truncate flexShrink={0}>{notice}</text> : null}
      {children}
      <box flexDirection={split ? "row" : "column"} marginTop={1} flexGrow={1} minHeight={0} overflow="hidden">
        {split || !paneFocused ? (
          <box width={split ? NAV_WIDTH : "100%"} flexShrink={split ? 0 : 1} flexDirection="column" minHeight={0}>
            {navTitle ? <text fg={colors.text.bright} flexShrink={0}>{navTitle}</text> : null}
            {useMouseRows ? selectOptions.map((item, index) => (
              <box
                key={item.key}
                height={1}
                width={selectWidth}
                backgroundColor={index === bounded ? colors.decoration.subtle : undefined}
                onMouseOver={() => { if (leftActive && index !== bounded) select(index); }}
                onMouseDown={() => { if (leftActive) onSelect(item.key); }}
              >
                <text fg={index === bounded && leftActive ? colors.accent.brand : colors.text.primary}>
                  {`${index === bounded && leftActive ? "▌" : " "} ${item.label}`}
                </text>
              </box>
            )) : (
              <MenuSelect options={selectOptions} selected={bounded} onSelectionChange={select}
                onActivate={(_index, item) => onSelect(item.key)} height={selectHeight}
                width={selectWidth} focused={leftActive} showDescription={false} />
            )}
          </box>
        ) : null}
        {split || paneFocused ? (
          <box flexGrow={1} flexDirection="column" minWidth={0} minHeight={0}
            border={split ? ["left"] : undefined} borderColor={split ? colors.border.default : undefined} paddingLeft={split ? 2 : 0}>
            {customPane ? <PaneHintContext.Provider value={setPaneHint}>{customPane}</PaneHintContext.Provider> : (
              <MenuScroll flexGrow={1}>
                {selectedPreview ? <MenuPreviewPane preview={selectedPreview} width={previewWidth} /> : null}
              </MenuScroll>
            )}
          </box>
        ) : null}
      </box>
    </MenuPage>
  );
}

export function MenuPrompt({ title, label, value, placeholder, error, busyLabel, onSubmit, onCancel, hint }: {
  title: string;
  label: string;
  value: string;
  placeholder?: string;
  error?: string;
  busyLabel?: string;
  onSubmit: (value: string) => void;
  onCancel: () => void;
  hint: string;
}) {
  return (
    <MenuPage title={title} interactive={false} hint={hint}>
      <FieldInput
        label={label}
        value={value}
        placeholder={placeholder}
        error={error}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />
      {busyLabel ? <box marginTop={1}><Spinner label={busyLabel} /></box> : null}
    </MenuPage>
  );
}

export function MenuSecretPrompt({ title, label, placeholder, error, busyLabel, onSubmit, onCancel, hint }: {
  title: string;
  label: string;
  placeholder?: string;
  error?: string;
  busyLabel?: string;
  onSubmit: (value: string) => void;
  onCancel: () => void;
  hint: string;
}) {
  return (
    <MenuPage title={title} interactive={false} hint={hint}>
      <SecretFieldInput
        label={label}
        placeholder={placeholder}
        error={error}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />
      {busyLabel ? <box marginTop={1}><Spinner label={busyLabel} /></box> : null}
    </MenuPage>
  );
}

export function MenuConfirm({ title, message, confirmLabel, busyLabel, onConfirm, onCancel }: {
  title: string;
  message: string;
  confirmLabel: string;
  busyLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  const { version } = useMenuChrome();
  const terminal = useTerminalIntegration();
  useEffect(() => {
    terminal.blocked("Waiting for confirmation");
    return () => { terminal.idle("Ready"); };
  }, [terminal]);
  const actions: ModalAction[] = [
    { key: "cancel", label: "Cancel", role: "cancel" },
    { key: "confirm", label: confirmLabel, role: "confirm", variant: "primary" },
  ];
  return (
    <Modal
      open
      title={`ATOM NEO · ${title}`}
      headerRight={version ? <text fg={colors.text.muted}>v{version}</text> : undefined}
      titleTruncate
      width={64}
      actions={actions}
      onAction={(key) => key === "confirm" ? onConfirm() : onCancel()}
      onClose={onCancel}
      hint="Tab/←/→ · Enter · Esc"
    >
      <text>{message}</text>
      {busyLabel ? <box marginTop={1}><Spinner label={busyLabel} /></box> : null}
    </Modal>
  );
}
