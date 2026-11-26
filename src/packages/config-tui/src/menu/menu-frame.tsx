import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { stringWidth } from "@atom-neo/shared";
import { FieldInput, Modal, Spinner, useTerminalIntegration, useTheme } from "@atom-neo/tui-kit";
import type { ModalAction } from "@atom-neo/tui-kit";
import { SecretFieldInput } from "../components/SecretFieldInput";
import { MenuScroll } from "./menu-scroll";
import { MenuSelect } from "./menu-select";

const MENU_WIDTH = 96;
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

function defaultPreview(item: MenuItem, hint: string): MenuPreview {
  return {
    title: item.label.replace(/[›‹]\s*/g, "").trim().toUpperCase(),
    lines: [item.detail ?? "", "", hint],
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

type MenuChrome = { version?: string; breadcrumb?: string };
const MenuChromeContext = createContext<MenuChrome>({});

export type MenuSelection = {
  selected: number;
  item?: MenuItem;
  select: (index: number) => void;
  activate: (index: number) => void;
};
const MenuSelectionContext = createContext<MenuSelection | undefined>(undefined);

/** Lets dashboard cards mirror and drive the MenuScreen selection. */
export function useMenuSelection(): MenuSelection | undefined {
  return useContext(MenuSelectionContext);
}

export function MenuChromeProvider({ version, breadcrumb, children }: MenuChrome & { children: ReactNode }) {
  return <MenuChromeContext.Provider value={{ version, breadcrumb }}>{children}</MenuChromeContext.Provider>;
}

export function useMenuChrome(): MenuChrome {
  return useContext(MenuChromeContext);
}

export function MenuStatus({ workspace, gateway, core, breadcrumb }: {
  workspace: string;
  gateway: "online" | "offline" | "unknown";
  core: "online" | "offline" | "unknown";
  breadcrumb?: string;
}) {
  const { colors } = useTheme();
  const { width } = useTerminalDimensions();
  const { breadcrumb: inheritedBreadcrumb } = useContext(MenuChromeContext);
  const crumbText = breadcrumb ?? inheritedBreadcrumb;

  const status = (value: string) => value === "online" ? colors.status.success : value === "offline" ? colors.status.warning : colors.text.muted;
  const contentWidth = menuContentWidth(width);
  const prefix = "workspace: ";
  const pathWidth = Math.max(1, contentWidth - stringWidth(prefix));
  const shown = truncateMiddle(workspace, pathWidth);
  const crumb = crumbText ? truncateByWidth(crumbText, contentWidth) : undefined;
  return (
    <box flexDirection="column" marginBottom={1} flexShrink={0}>
      {crumb ? <text fg={colors.text.muted} wrapMode="none" truncate>{crumb}</text> : null}
      <text fg={colors.text.muted} wrapMode="none" truncate>{`${prefix}${shown}`}</text>
      <box flexDirection="row" gap={2} flexShrink={0}>
        <text fg={status(gateway)} flexShrink={0}>Gateway: {gateway}</text>
        <text fg={status(core)} flexShrink={0}>Core: {core}</text>
      </box>
    </box>
  );
}

/** Shared OpenTUI menu surface: frame, status header, list and keyboard navigation. */
export function MenuScreen({ title, workspace, gateway, core, items, onSelect, onBack, onDelete, onSelectionChange, hint, error, notice, suspended = false, preview, breadcrumb, initialSelection = 0, renderList = true, showPreview = true, brandTitle = true, panelHeight, children }: {
  title: string;
  workspace: string;
  gateway: "online" | "offline" | "unknown";
  core: "online" | "offline" | "unknown";
  items: MenuItem[];
  onSelect: (key: string) => void;
  onBack: () => void;
  onDelete?: () => void;
  onSelectionChange?: (index: number) => void;
  hint: string;
  error?: string;
  notice?: string;
  /** Keep the list visible but release all keyboard handling to an overlay. */
  suspended?: boolean;
  preview?: (item: MenuItem) => MenuPreview;
  breadcrumb?: string;
  initialSelection?: number;
  /** Hide the native Select when another surface (Home cards) owns navigation. */
  renderList?: boolean;
  /** Hide the right preview pane independently of the list. */
  showPreview?: boolean;
  /** Prefix the window title with ATOM NEO; disable when the page owns the brand. */
  brandTitle?: boolean;
  /** Optional taller shell for pages whose cards need extra vertical room. */
  panelHeight?: number;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const { version } = useContext(MenuChromeContext);
  const { width, height: screenHeight } = useTerminalDimensions();
  // Keep the 24-row shell; only shrink below 26 rows. If the Modal's default
  // 1/3 anchor would push the shell off-screen, pin it to the top instead.
  const menuHeight = panelHeight ?? Math.min(24, Math.max(16, screenHeight - 2));
  const menuPlacement = screenHeight - Math.floor(screenHeight / 3) < menuHeight ? "top" : "center";
  const contentWidth = menuContentWidth(width);
  const versionText = version ? `v${version}` : "";
  const titleMax = Math.max(1, contentWidth - (versionText ? stringWidth(versionText) + 1 : 0));
  const titleText = truncateByWidth(brandTitle ? `ATOM NEO · ${title}` : title, titleMax);
  const [selected, setSelected] = useState(initialSelection);
  const bounded = items.length === 0 ? 0 : Math.min(selected, items.length - 1);
  const split = width >= SPLIT_MIN_WIDTH;
  const showInlineDetail = width >= 64 && !split;
  const selectedItem = items[bounded];
  const previewWidth = Math.max(12, contentWidth - NAV_WIDTH - 3);
  const selectedPreview = selectedItem
    ? preview?.(selectedItem) ?? defaultPreview(selectedItem, hint)
    : undefined;
  const selectWidth = split ? NAV_WIDTH - 2 : Math.max(8, contentWidth - 2);
  const selectHeight = split
    ? Math.min(10, Math.max(1, items.length))
    : Math.min(Math.max(1, items.length), Math.max(4, menuHeight - 8));
  const textWidth = selectWidth - (items.length > selectHeight ? 4 : 3);
  const labelMax = Math.max(4, textWidth);
  // Select descriptions render on a second line; keep the existing one-line
  // single-column contract by folding detail into the truncated label.
  const selectOptions = items.map(item => ({
    key: item.key,
    label: truncateByWidth(
      showInlineDetail && item.detail?.trim() ? `${item.label} · ${item.detail}` : item.label,
      labelMax,
    ),
  }));
  const activate = (index: number) => {
    const item = items[index];
    if (item) onSelect(item.key);
  };
  const selection: MenuSelection = {
    selected: bounded,
    item: selectedItem,
    select: setSelected,
    activate,
  };

  useEffect(() => {
    setSelected(initialSelection);
  }, [title, initialSelection]);

  useEffect(() => {
    onSelectionChange?.(bounded);
  }, [bounded, onSelectionChange]);

  useKeyboard((event) => {
    if (!suspended && event.name === "delete" && onDelete) onDelete();
  });

  return (
    <MenuSelectionContext.Provider value={selection}>
    <Modal
      open
      title={titleText}
      headerRight={version ? <text fg={colors.text.muted} wrapMode="none">{versionText}</text> : undefined}
      titleTruncate
      width={MENU_WIDTH}
      height={menuHeight}
      placement={menuPlacement}
      titlePadding={0}
      contentPaddingX={0}
      interactive={!suspended}
      onClose={onBack}
      hint={truncateByWidth(hint, contentWidth)}
    >
      <box flexDirection="column" flexGrow={1} height="100%" minHeight={0}>
        <MenuStatus workspace={workspace} gateway={gateway} core={core} breadcrumb={breadcrumb} />
        {error ? <box marginBottom={1} flexShrink={0}><text fg={colors.status.error}>{error}</text></box> : null}
        {notice ? <box marginBottom={1} flexShrink={0}><text fg={colors.status.success}>{notice}</text></box> : null}
        {children}
        {split && (renderList || showPreview) ? (
          <box flexDirection="row" flexGrow={1} minHeight={0} alignItems="stretch">
            {renderList ? (
              <box width={NAV_WIDTH} flexDirection="column">
                <MenuSelect
                  options={selectOptions}
                  selected={bounded}
                  onSelectionChange={(index) => setSelected(index)}
                  onActivate={activate}
                  height={selectHeight}
                  width={selectWidth}
                  focused={!suspended}
                  showDescription={false}
                />
              </box>
            ) : null}
            {showPreview ? (
              <box
                flexGrow={1}
                flexDirection="column"
                alignSelf="stretch"
                minHeight={0}
                border={["left"]}
                borderStyle="single"
                borderColor={colors.border.default}
                paddingLeft={2}
              >
                <MenuScroll flexGrow={1}>
                  {selectedPreview ? <MenuPreviewPane preview={selectedPreview} width={previewWidth} /> : null}
                </MenuScroll>
              </box>
            ) : null}
          </box>
        ) : renderList ? (
          <box flexDirection="column">
            <MenuSelect
              options={selectOptions}
              selected={bounded}
              onSelectionChange={(index) => setSelected(index)}
              onActivate={activate}
              height={selectHeight}
              width={selectWidth}
              focused={!suspended}
              showDescription={false}
            />
          </box>
        ) : null}
      </box>
    </Modal>
    </MenuSelectionContext.Provider>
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
  const { colors } = useTheme();
  const { version, breadcrumb } = useMenuChrome();
  return (
    <Modal
      open
      title={`ATOM NEO · ${title}`}
      breadcrumb={breadcrumb}
      headerRight={version ? <text fg={colors.text.muted}>v{version}</text> : undefined}
      titleTruncate
      width={72}
      interactive={false}
      onClose={onCancel}
      hint={hint}
    >
      <FieldInput
        label={label}
        value={value}
        placeholder={placeholder}
        error={error}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />
      {busyLabel ? <box marginTop={1}><Spinner label={busyLabel} /></box> : null}
    </Modal>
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
  const { colors } = useTheme();
  const { version, breadcrumb } = useMenuChrome();
  return (
    <Modal
      open
      title={`ATOM NEO · ${title}`}
      breadcrumb={breadcrumb}
      headerRight={version ? <text fg={colors.text.muted}>v{version}</text> : undefined}
      titleTruncate
      width={72}
      interactive={false}
      onClose={onCancel}
      hint={hint}
    >
      <SecretFieldInput
        label={label}
        placeholder={placeholder}
        error={error}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />
      {busyLabel ? <box marginTop={1}><Spinner label={busyLabel} /></box> : null}
    </Modal>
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
