import { useTheme } from "@atom-neo/tui-kit";

export type MenuSelectOption = {
  key: string;
  label: string;
  description?: string;
};

/**
 * Native OpenTUI Select wrapper.
 *
 * Keyboard (↑/↓, Shift+↑/↓, Enter), scroll indicators, wrapping and the
 * selected-row background all come from the renderable; this component only
 * maps menu options and theme colors onto it.
 */
export function MenuSelect({
  options,
  selected,
  onSelectionChange,
  onActivate,
  height = 10,
  width = "100%",
  focused = true,
  showDescription = true,
  emptyText = "No items.",
}: {
  options: MenuSelectOption[];
  selected: number;
  onSelectionChange: (index: number, option: MenuSelectOption) => void;
  onActivate: (index: number, option: MenuSelectOption) => void;
  height?: number;
  width?: number | `${number}%`;
  focused?: boolean;
  showDescription?: boolean;
  emptyText?: string;
}) {
  const { colors } = useTheme();
  if (options.length === 0) {
    return <text fg={colors.text.muted}>{emptyText}</text>;
  }
  const bounded = Math.max(0, Math.min(selected, options.length - 1));
  const selectOptions = options.map(option => ({
    name: option.label,
    description: option.description ?? "",
    value: option.key,
  }));

  return (
    <select
      width={width}
      height={Math.max(1, height)}
      flexShrink={1}
      minHeight={1}
      focused={focused}
      options={selectOptions}
      selectedIndex={bounded}
      showDescription={showDescription}
      showScrollIndicator
      showSelectionIndicator={focused}
      wrapSelection
      fastScrollStep={5}
      backgroundColor="transparent"
      focusedBackgroundColor="transparent"
      textColor={colors.text.primary}
      focusedTextColor={colors.text.bright}
      selectedBackgroundColor={colors.decoration.subtle}
      selectedTextColor={focused ? colors.accent.brand : colors.text.primary}
      descriptionColor={colors.text.muted}
      selectedDescriptionColor={colors.text.secondary}
      onChange={(index) => {
        // The controlled selectedIndex write emits the same index back.
        if (index === bounded) return;
        const option = options[index];
        if (option) onSelectionChange(index, option);
      }}
      onSelect={(index) => {
        const option = options[index];
        if (option) onActivate(index, option);
      }}
    />
  );
}
