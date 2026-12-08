import { useState } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { ModalActionBar, useTheme } from "@atom-neo/tui-kit";
import type { ModalAction } from "@atom-neo/tui-kit";
import type { ProviderPreset } from "@atom-neo/shared";
import { MenuSelect } from "../menu/menu-select";
import { ProviderFieldRow } from "./ProviderFieldRow";

const ACTIONS: ModalAction[] = [
  { key: "cancel", label: "Cancel", role: "cancel" },
  { key: "use", label: "Use preset", variant: "primary" },
];

export function ProviderPresets({ choices, width, onChoose, onCancel }: {
  choices: readonly { id: string; label: string; preset?: ProviderPreset }[];
  width: number;
  onChoose: (index: number) => void;
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState(0);
  const [action, setAction] = useState(-1);
  const { colors } = useTheme();
  const { height } = useTerminalDimensions();
  const compact = height < 21;
  const split = width >= 52;
  const preview = choices[selected]!;
  const listWidth = split ? 19 : width;
  const previewWidth = split ? width - listWidth - 3 : width;
  const previewRow = { width: previewWidth, labelColumns: 12 };
  const activate = (index: number) => index === 0 ? onCancel() : onChoose(selected);

  useKeyboard(event => {
    if (event.ctrl || event.meta) return;
    const { name } = event;
    if (name === "escape") onCancel();
    else if (name === "tab") setAction(action < 0 ? 1 : -1);
    else if (action >= 0) {
      if (name === "up") setAction(-1);
      if (name === "left" || name === "right") setAction(1 - action);
      if (name === "enter" || name === "return") activate(action);
    }
  });

  return (
    <>
      <text fg={colors.text.bright} flexShrink={0}>Provider presets</text>
      <box flexDirection={split ? "row" : "column"} flexGrow={1} minHeight={1} overflow="hidden" gap={split ? 1 : 0}>
        <MenuSelect options={choices.map(choice => ({ key: choice.id, label: choice.label }))}
          width={listWidth} height={split ? choices.length : compact ? 3 : 5}
          focused={action < 0} selected={selected} onSelectionChange={setSelected}
          onActivate={onChoose} showDescription={false} />
        {(split || !compact) ? (
          <box flexDirection="column" minHeight={0} minWidth={0} flexGrow={1} overflow="hidden"
            border={split ? ["left"] : undefined} borderColor={split ? colors.border.default : undefined}
            paddingLeft={split ? 1 : 0}>
            {split ? <text fg={colors.text.bright} flexShrink={0}>{preview.label}</text> : null}
            {preview.preset ? (
              <>
                {split ? <ProviderFieldRow {...previewRow} label="Provider ID" value={preview.id} /> : null}
                <ProviderFieldRow {...previewRow} label="Protocol" value={preview.preset.protocol ?? "Jev"} />
                <ProviderFieldRow {...previewRow} label="API key env" value={preview.preset.apiKeyEnv || "Optional"} />
                {preview.preset.baseUrl ? <ProviderFieldRow {...previewRow} label="Base URL" value={preview.preset.baseUrl} /> : null}
              </>
            ) : <text fg={colors.text.secondary}>Choose a provider ID and enter its connection settings.</text>}
          </box>
        ) : null}
      </box>
      <ModalActionBar pane compact={compact} actions={ACTIONS} selectedIndex={action}
        onActivate={item => activate(item.key === "cancel" ? 0 : 1)} />
    </>
  );
}
