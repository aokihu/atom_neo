import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { useTheme } from "@atom-neo/tui-kit";
import { truncateByWidth } from "./menu-frame";
import { MenuSelect } from "./menu-select";

export type EditorPane = { focused: boolean; width: number };

export function MenuEditorList({ title, rows, selected, onSelectionChange, onActivate, actionStart, focused, width, height }: {
  title: string;
  rows: string[];
  selected: number;
  onSelectionChange: (index: number) => void;
  onActivate: (index: number) => void;
  actionStart?: number;
  height?: number;
} & EditorPane) {
  const { colors } = useTheme();
  const { height: rowsAvailable } = useTerminalDimensions();
  useKeyboard(event => {
    if (!focused || event.name !== "tab" || actionStart == null) return;
    onSelectionChange(selected < actionStart || selected + 1 >= rows.length ? actionStart : selected + 1);
  });
  return (
    <>
      <text fg={colors.text.bright} wrapMode="none" truncate flexShrink={0}>{title}</text>
      <MenuSelect options={rows.map((label, index) => ({ key: String(index), label: truncateByWidth(label, width - 4) }))}
        selected={selected} onSelectionChange={onSelectionChange} onActivate={onActivate}
        height={Math.max(1, Math.min(height ?? rows.length, rowsAvailable - 10))} focused={focused} showDescription={false} />
    </>
  );
}
