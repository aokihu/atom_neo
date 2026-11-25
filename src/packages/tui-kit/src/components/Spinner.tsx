import { useState } from "react";
import { useAnimationTick } from "@opentui/react";
import { useTheme } from "../theme";

const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

/** Best-effort activity indicator; label text is always visible in tests. */
export function Spinner({ label, color }: { label?: string; color?: string }) {
  const { colors } = useTheme();
  const [frame, setFrame] = useState(0);
  // Test renderers drive frames manually; pause the clock to keep act() quiet.
  useAnimationTick(process.env.NODE_ENV === "test" ? undefined : 10, () => {
    setFrame(value => (value + 1) % FRAMES.length);
  });
  return (
    <text fg={color ?? colors.accent.brand} wrapMode="none" truncate>
      {`${FRAMES[frame]}${label ? ` ${label}` : ""}`}
    </text>
  );
}
