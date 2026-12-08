import { useState } from "react";
import { Modal } from "../modal";
import type { ModalAction } from "../modal";
import { SelectableRow, useTheme } from "@atom-neo/tui-kit";
import { useMenuChrome } from "../menu/menu-frame";
import { MenuEditorList } from "../menu/menu-editor-list";
import type { EditorPane } from "../menu/menu-editor-list";

const LEVELS = ["advanced", "balanced", "basic"] as const;

const LEVEL_LABELS: Record<string, string> = {
  advanced: "Advanced (complex tasks)",
  balanced: "Balanced (daily use)",
  basic: "Basic (quick tasks)",
};

const ACTIONS: ModalAction[] = [
  { key: "back", label: "Back", role: "cancel" },
  { key: "save", label: "Save", role: "confirm", variant: "primary" },
];

type Profiles = { advanced: string; balanced: string; basic: string; fast?: string };

export function ProfilesModal({ profiles, modelIds, onSubmit, onBack, pane }: {
  profiles: Profiles;
  modelIds: string[];
  onSubmit: (profiles: Profiles) => void;
  onBack: () => void;
  pane?: EditorPane;
}) {
  const { colors } = useTheme();
  const { version } = useMenuChrome();
  const [draft, setDraft] = useState({ ...profiles });
  const [levelIndex, setLevelIndex] = useState(0);

  const options = modelIds.length > 0 ? modelIds : [profiles.balanced];

  const cycle = (index: number) => {
    const level = LEVELS[index];
    setDraft(prev => {
      const i = options.indexOf(prev[level]);
      return { ...prev, [level]: options[(i + 1) % options.length] };
    });
  };

  if (pane) return (
    <MenuEditorList {...pane} title="Model Profiles"
      rows={[...LEVELS.map(level => `${LEVEL_LABELS[level].split(" (")[0]}: ${draft[level]}`), "Apply"]}
      selected={levelIndex} onSelectionChange={setLevelIndex} actionStart={LEVELS.length}
      onActivate={index => index === LEVELS.length ? onSubmit(draft) : cycle(index)} />
  );

  return (
    <Modal
      open
      title="ATOM NEO · MODEL PROFILES"
      headerRight={version ? <text fg={colors.text.muted}>v{version}</text> : undefined}
      titleTruncate
      width={64}
      actions={ACTIONS}
      defaultActionKey="save"
      onClose={onBack}
      onAction={(key) => {
        if (key === "save") onSubmit(draft);
        else onBack();
      }}
      listLength={LEVELS.length}
      selectedListIndex={levelIndex}
      onListNavigate={setLevelIndex}
      onListActivate={cycle}
      hint="↑/↓ level · Enter cycle model · Tab actions"
    >
      <box flexDirection="column">
        {LEVELS.map((level, i) => (
          <SelectableRow
            key={level}
            selected={i === levelIndex}
            label={LEVEL_LABELS[level]}
            labelWidth={28}
            detail={draft[level]}
          />
        ))}
      </box>
    </Modal>
  );
}
