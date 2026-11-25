# @atom-neo/tui-kit

Shared OpenTUI primitives for `@atom-neo/tui` (chat) and `@atom-neo/config-tui` (wizard).
Depends only on `@atom-neo/shared`, OpenTUI, and React.

## Layout

| Path | Responsibility |
|------|----------------|
| `src/theme.tsx` | Single palette source (`THEMES`), `getTheme`, `ThemeProvider`, `useTheme` |
| `src/modal/Modal.tsx` | Modal layout, positioning, keyboard state |
| `src/modal/ModalActionBar.tsx` | Action button row |
| `src/modal/types.ts` | Shared Modal types (`ModalProps`, `ModalAction`, anchor types, `chrome`, `hint`) |
| `src/components/FieldInput.tsx` | Single-line modal form field |
| `src/components/SelectableRow.tsx` | `▸` + selected-background list row |
| `src/components/Spinner.tsx` | Activity spinner + label; uses the renderer animation clock (paused under `NODE_ENV=test`) |
| `src/terminal.ts` | Capability-safe title/program-status/notification/OSC52 helpers + `useTerminalIntegration` |

## Theme provider

`ThemeProvider` accepts either form:

```tsx
// config-tui: theme name
<ThemeProvider theme={wizard.theme}>

// tui: precomputed colors + syntax style
<ThemeProvider value={theme}>
```

`getTheme(name)` falls back to `DEFAULT_THEME` for unknown names and returns colors.
`ThemeProvider` attaches a renderer-owned `SyntaxStyle`; components that highlight code or
Markdown must be rendered under it.

## Modal keyboard map

Modes are selected by whether `listLength > 0`.

| Mode | Keys |
|------|------|
| Both | `Esc` closes |
| List | `Up`/`Down` navigate the list; `Enter` activates the list item |
| List | `Tab`/`Left`/`Right` focus the action bar without moving list selection |
| List, actions focused | `Left`/`Right`/`Tab` cycle actions; `Enter` triggers the action |
| Non-list | `Tab`/`Right` next action, `Left` previous action, `Enter` triggers |

`chrome="plain"` (default) is the chat TUI look; `chrome="bordered"` adds the config
wizard border. `hint` renders a muted helper line below the action bar.

`breadcrumb` renders an optional muted parent-context row below the title. Callers
must pass it explicitly; it is never read from a global context.

`headerRight` renders optional content at the right edge of the title row. The title
area shrinks with `minWidth=0` while `headerRight` keeps its width, and titles are
single-line truncated when `headerRight` is present. `titleTruncate` opts into the
same single-line behavior without `headerRight`; with neither prop, existing Modals
keep their original wrapping behavior. Callers that need a strict single-line fit
should pre-truncate the title with `stringWidth` from `@atom-neo/shared`.

`focusRef` is optional. When supplied, the modal panel becomes a focusable renderable so
the host can move OpenTUI focus into the modal while it is open and restore it afterwards.
Callers that use form fields (for example `config-tui`) leave it unset.
