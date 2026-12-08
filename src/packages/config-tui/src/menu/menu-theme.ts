import { getTheme } from "@atom-neo/tui-kit";
import type { ThemeValue } from "@atom-neo/tui-kit";

const edex = getTheme("edex").colors;
const graphite: ThemeValue = {
  colors: {
    ...edex,
    bg: { ...edex.bg, page: "#11151C", popup: "#191F29", input: "#1B2430" },
    border: { default: "#3B4858" },
    decoration: { subtle: "#1B2430" },
    text: { ...edex.text, bright: "#E7EDF4", primary: "#E7EDF4", secondary: "#A5B2C2", muted: "#A5B2C2" },
    accent: { brand: "#70D5E8" },
    status: { ...edex.status, warning: "#E9BC77" },
  },
};

export function getMenuTheme(name: string): ThemeValue {
  return name === "edex" ? graphite : getTheme(name);
}
