import { useTheme } from "@atom-neo/tui-kit";
import { truncateByWidth } from "../menu/menu-frame";

export function fieldLabelWidth(width: number, columns = 18) {
  return Math.min(columns, Math.floor(width / 2));
}

export function ProviderFieldRow({ id, label, value, width, labelColumns, active = false, configured, suffix, onPress }: {
  id?: string;
  label: string;
  value: string;
  width: number;
  labelColumns?: number;
  active?: boolean;
  configured?: boolean;
  suffix?: "▾" | "▴" | "›";
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const labelWidth = fieldLabelWidth(width, labelColumns);
  return (
    <box id={id} height={1} flexShrink={0} flexDirection="row" gap={1}
      onMouseUp={onPress ? event => { if (event.button === 0) onPress(); } : undefined}>
      <text width={labelWidth} fg={active ? colors.accent.brand : colors.text.secondary} wrapMode="none">
        {truncateByWidth(label, labelWidth)}
      </text>
      <box flexDirection="row" flexGrow={1} minWidth={0}
        backgroundColor={active ? colors.bg.popup : colors.bg.input}>
        <text width={1} fg={colors.accent.brand}>{active ? "▌" : " "}</text>
        <text flexGrow={1} minWidth={0} fg={configured ? colors.status.success : colors.text.bright} wrapMode="none">
          {truncateByWidth(value, width - labelWidth - 3 - (suffix ? 2 : 0))}
        </text>
        {suffix ? <text width={2} flexShrink={0} fg={active ? colors.accent.brand : colors.text.secondary}>{suffix}</text> : null}
      </box>
    </box>
  );
}
