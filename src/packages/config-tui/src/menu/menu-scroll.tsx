import type { ReactNode } from "react";

/**
 * Native OpenTUI ScrollBox wrapper.
 *
 * Wheel scrolling works without focus; passing `focusable` opts into
 * PageUp/PageDown/Home/End and arrow-key scrolling. `sticky` keeps the
 * viewport pinned to the latest content (logs, streaming output).
 */
export function MenuScroll({
  children,
  width,
  height,
  flexGrow,
  sticky = false,
  focusable = false,
  focused,
  paddingLeft,
  paddingRight,
}: {
  children: ReactNode;
  width?: number | `${number}%`;
  height?: number | `${number}%`;
  flexGrow?: number;
  sticky?: boolean;
  focusable?: boolean;
  focused?: boolean;
  paddingLeft?: number;
  paddingRight?: number;
}) {
  return (
    <scrollbox
      width={width}
      height={height}
      flexGrow={flexGrow}
      minHeight={0}
      scrollY
      stickyScroll={sticky}
      stickyStart={sticky ? "bottom" : undefined}
      focusable={focusable}
      focused={focused}
      paddingLeft={paddingLeft}
      paddingRight={paddingRight}
    >
      {children}
    </scrollbox>
  );
}
