// @atom-neo/tui-kit — shared theme, modal, and form/list primitives
export { DEFAULT_THEME, THEMES, ThemeProvider, getTheme, useTheme } from "./theme";
export type { ThemeColors, ThemeName, ThemeValue } from "./theme";
export { Modal, ModalActionBar } from "./modal";
export type {
  ModalAction,
  ModalActionRole,
  ModalActionVariant,
  ModalAnchorPoint,
  ModalAnchorRect,
  ModalChrome,
  ModalOffset,
  ModalPlacement,
  ModalProps,
} from "./modal";
export { FieldInput } from "./components/FieldInput";
export { SelectableRow } from "./components/SelectableRow";
export { Spinner } from "./components/Spinner";
export {
  ATOM_STATUS_ID,
  copyToClipboard,
  reportProgramStatus,
  sendNotification,
  setTerminalTitle,
  terminalTitle,
  useTerminalIntegration,
} from "./terminal";
export type { TerminalRenderer } from "./terminal";
export { ensureBunRuntimePluginSupport } from "./runtime-plugin-support";
