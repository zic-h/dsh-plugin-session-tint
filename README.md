# Sidebar session tint

Colors the session rows in the left sidebar, lets you pick a color per session
from the session's context menu, and controls how strong the wash is.

- **Default color:** a stable hash of the session id, so a conversation keeps its
  color across reloads, reordering, and new workspaces.
- **Manual color:** right-click a session (or open its **...** menu) and use
  **Session color** — five fixed palette colors, a **recent** chip that holds the
  color you last took from the picker (it takes the sixth slot), a rainbow chip
  that opens the native color picker for any color, and **Automatic color**,
  which clears the pick. Each chip shows a composite dot of the exact result at
  the current strength. A picker color equal to one of the five fixed presets
  keeps the sixth slot on its default, so no chip is duplicated.
  Preset and automatic picks close the menu so the new wash is visible; a custom
  pick keeps the menu open (unmounting the input mid-drag would discard the
  choice), so press Escape or click elsewhere to dismiss it.
- **Strength:** the **soft / medium / strong** switch on the right of the color
  row sets the alpha of every wash: 14 % / 26 % / 46 % on the light sidebar,
  22 % / 36 % / 56 % on the dark one. A picked color can therefore be tuned from
  a hint to nearly the saturated swatch, and the preview dots follow the setting.
- Picks, the recent color, and strength are stored in this browser's
  `localStorage` (per session id, as `#rrggbb`) and merged with other tabs
  through the `storage` event. They
  never leave the machine: another device, browser, or `dsh web` address starts
  from the defaults.
- The wash is painted with `background-image`, so the row's own hover, open menu,
  current-session, and drag-hint grays still show, with the tint composited over
  them.
- Menu text follows the active locale (English and Chinese are translated;
  other locales fall back to English).
- Disabling the bundle in **Plugins** removes both the wash and the menu row.

## Install

- **Market:** once listed, install it from the Plugins page's Discover tab.
- **From this checkout:** `dsh plugin --profile <name> add /path/to/dsh-plugin-session-tint`,
  or add the directory from **Plugins → Add plugin** in the desktop app.
- **From npm** (after publishing): `dsh plugin --profile <name> add dsh-plugin-session-tint`.

Requirements: a DSH build that ships `sidebar.footer.action`,
`sidebar.workspaces.session.menu.item`, and the session row's `data-row-key`
attribute (0.2.x). No configuration, no build step, no dependencies.

## How it works

Two slot occupants, both Client-only:

| Slot | Occupant | Role |
| --- | --- | --- |
| `sidebar.footer.action` | a `<style>` element | Publishes the row paint rule and one tint rule per Session, from the workspace snapshot, the picks, and the scheme + strength. |
| `sidebar.workspaces.session.menu.item` | the `Session color` row | Renders the swatches in the shared session context menu, writes the pick, and carries its own stylesheet. |

Each surface carries its own stylesheet, so the menu row never depends on the
sidebar footer being mounted.

Rows are addressed by `[role="treeitem"][data-row-key^="session:"]`, which the
sidebar's session list already sets, so the tint survives theme switches and
row re-renders. Composite previews use `color-mix()` against
`--dsw-specific-sidebar-fill`, so the dot matches what the row paints. The menu
row dismisses through the owner's `useMenuOpenState` hook. Every theme token
reference carries a literal fallback, because an unresolved `var()` drops the
whole declaration that uses it.

Neither occupant writes DOM outside its component, scans the DOM, or imports a
Harness Client package. A missing service or blocked `localStorage` degrades to
default colors and strength instead of breaking the UI.

## Files

| File | Role |
| --- | --- |
| `index.js` | Host half: no-op row payload. |
| `client.js` | Web half: row stylesheet and the context-menu color row. |
| `cordis.patch.yml` | Bundle patch inserting the plugin row. |
| `locale/` | Plugin Manager title, description, detail document. |
| `docs/` | Detail page image. |
| `icon.svg` | Plugin Manager icon. |
