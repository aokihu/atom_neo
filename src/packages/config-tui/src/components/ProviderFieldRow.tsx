import { useTheme } from "@atom-neo/tui-kit";
import { truncateByWidth } from "../menu/menu-frame";

export function ProviderFieldRow({ id, label, value, width, labelColumns = 18, active = false, configured, onPress }: {
  id?: string;
  label: string;
  value: string;
  width: number;
  labelColumns?: number;
  active?: boolean;
  configured?: boolean;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const labelWidth = Math.min(labelColumns, Math.floor(width / 2));
  return (
    <box id={id} height={1} flexShrink={0} flexDirection="row" gap={1}
      onMouseUp={onPress ? event => { if (event.button === 0) onPress(); } : undefined}>
      <text width={labelWidth} fg={active ? colors.accent.brand : colors.text.secondary} wrapMode="none">
        {truncateByWidth(label, labelWidth)}
      </text>
      <box flexDirection="row" flexGrow={1} minWidth={0}
        backgroundColor={active ? colors.bg.popup : colors.bg.input}>
        <text width={1} fg={colors.accent.brand}>{active ? "▌" : " "}</text>
        <text fg={configured ? colors.status.success : colors.text.bright} wrapMode="none">
          {truncateByWidth(value, width - labelWidth - 3)}
        </text>
      </box>
    </box>
  );
}
