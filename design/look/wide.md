# Wide windows

A topic of [Look](../look.md): the iPad and Android tablets (task 062, issue 71), two panes, the widths of the
screens, the wide terminal, a hardware keyboard and a pointer, the close confirmation as a popover.

## One pane or two

- **Two panes from 720 CSS px of width, by the window's width alone** (`src/lib/layout.svelte.ts`: `WIDE`, `twoPanes`,
  `Layout`, watched once by `App` on `resize`). 720 is a side of 320 px plus a detail of 400, a phone's width, so every
  screen of the detail already fits. It puts iPad portrait (744–1032) and the 2/3 Split View in two panes, the 1/3
  Split View and Slide Over in one, and also **phones in landscape** (812–956), as Mail does on large iPhones.
  The width follows rotation, Split View, Stage Manager and Android's multi-window live; the device type never
  decides. Rejected: a height condition (Android shrinks the page under its keyboard, which would flip the layout on
  every focus); a higher threshold (iPad portrait would stay one stretched column); the user agent or Tauri's
  `os` plugin (a phone in landscape and an iPad in a narrow Split View are the same problem as a phone).
- **`splits(wide, base, fullTerminal)`**: two panes only in a wide window, over the board (`home`) and not while the
  terminal takes the whole width. On `no-machines` there is no board to keep beside anything, so it stays the one
  centred column.
- **`html.split`, a class on the root, not a media query**: JavaScript must know the same fact (the routes, the edge
  swipe), and `split` is also false on `no-machines` and under a full-width terminal, which no media query can say.
  `App` toggles it in one effect, as `html.scanning` is toggled for the scanner.
- **The pane's tokens** (`tokens.css`, ours, not gpui's): `--side` (`clamp(320px, 30vw, 380px)` plus the left safe
  area), `--pane-left` (`0px`), `--pane-width` (`100vw`) and `--pane-safe-left` (the left safe area), which
  `html.split` sets to the side, the rest of the window and `0px`, on the root itself so `--gutter` and
  `--gutter-form`, computed from `--pane-width`, follow. `body` drops its left padding there: the side pads the safe
  area. Fixed layers that assumed the whole window start at `--pane-left`: the toasts, the terminal's screen and the
  chat while the keyboard is open.

## The side and the detail

- **The side**: an `aside`, fixed on the left, full height, its own vertical scroll (`overscroll-behavior: contain`),
  a 1 px `--border` on its right, holding the connection bar (fixed at its top, as wide as the side,
  `:global(html.split) .connection`) and the board exactly as on the phone. While a keyboard covers part of the
  window it follows the visual viewport (`Keyboard`), so the chat's keyboard does not push it away.
- **The detail scrolls as the document**, not in a box of its own: the chat's header, thread and composer and every
  `NavBar` depend on the document's scroll (`window.scrollY`, `position: sticky`, the thread's scroll to the end);
  moving them into a scrolling box would rewrite them all. So `.page` only moves right by `--pane-left`. Rejected:
  two scrolling boxes, as Mail's split view.
- **The side replaces the detail, the detail stacks**: in two panes a row of the board, the board's `Start` and the
  picker's ⓘ, `Scan again` and `Add machine` `settle` their route over the base (`side` in `App`), so tapping rows swaps the agent on the right
  and the stack never grows behind them; what the detail opens (the terminal, changes, files, a subagent) is pushed
  as on the phone, so a subagent opened from a chat still goes back to its parent. In one pane they push as before.
  So a machine's screen or Add machine opened in two panes no longer returns to the agent under it: its row is one tap
  away.
- **The menu and the picker in two panes** (#101): the side's bar has the menu button and the machine button on every
  route, since the board is always in sight there (`menuable`). The drawer opens over the side from the window's
  left edge by its button only, with no edge swipe; the picker is the popover under the bar's machine button,
  centred when opened from the drawer's card. #94 makes the menu a sidebar and its rail.
- **The row on the right is marked**: `--selected` fill and `aria-current="true"` (`Board`'s `selected`, the open
  chat's pane on the shown machine).
- **No back button straight over the board** (`NavBar`'s `rooted`): the board is in sight, so `‹ Agents` would only
  empty the detail. The `.start` column stays, so the title keeps its place. Every other screen keeps its back
  button and label.
- **With nothing open**, one line in `--muted`, `Choose an agent`, 40vh down, only when the board lists an agent.
- **No edge swipe in two panes** (`edgeSwipe` is `none` there, the menu's included): the detail's left edge is not the screen's edge, and
  a drag there would start on the board. The back button does the same. Android's system back goes back as on the
  phone: from an agent over the board it empties the detail, and on the base it leaves the app.
- **The agent's screen is topmost in two panes**: no connection bar above it, so its bar reaches over the safe area
  as the other screens' do, and the connection bar lives in the side on every route. The terminal's head has its own
  height for the toasts (`terminalHead`), since `barHeight` is the side's bar there.
- **A rotation never remounts the open screen**: `.page` and its route chain are one block in both modes; only the
  board moves between the page and the side (its folds and search are module state, `folds`, `boardSearch`).

## Widths

- **Reading screens keep a centred column of at most 760 px** (`--column`): `Changes`, `Files`, `Issues`, `Issue` and
  the agent's chat (header, thread, composer). **Forms keep 520 px** (`--form`): `Start`, `Add machine`, `Machine`.
  Their side padding is `--gutter` or `--gutter-form`, `max(--inset-wide, (pane − measure) / 2)`, so on a phone it is
  the 16 px it was and the screens are pixel-identical.
- **The bar still spans the pane** (`NavBar`'s `measure`): only the sticky bar's side margins follow the screen's
  gutter, its own padding stays, so its veil covers the pane's width and its buttons sit at the pane's edges. Until
  062 the forms capped the whole screen, bar included, at 520 px, so their bar was a segment on a wide window.
  The composer's ground spans the pane the same way, its negative margins being the gutter.
- **Code keeps the whole width**: `Diff`, `File` and the terminal, whose lines are as long as they are.

## The terminal

- **In the detail by default, with a `Full width` switch** (`maximize-2`, before the fit switch, only in a wide
  window, `aria-pressed`, `--soft` off and `--accent` on, the fit switch's styles). On, `splits` is false, the side
  goes and the terminal takes the window; it is remembered until the app restarts (`layout.full`). Fitting needs
  nothing new: hiding the side changes the terminal's box, and a new size opens a new view, as a rotation does
  (`design/terminal/fit.md` › Only a new size opens again). Rejected: always the whole window (the terminal would not be on
  the right, as two panes promise), never (an 11-inch iPad in portrait would get about 65 columns).
- **`Fit to this screen`**, not `Fit to this phone`: the same switch on a phone and a tablet; the `smartphone` icon
  stays.

## Hardware keyboard

- **Stray keys reach the terminal** (`Typing.stray`, `Typist.take`, a `keydown` on the document in the terminal's
  screen): a key that nothing else owns focuses the hidden field and is sent, so typing works without a tap on the
  grid. Nothing owns it when it is aimed at the page (`body`, the root) or at the terminal's screen off any control,
  and nothing handled it before (`strays` in `keyboard.svelte.ts`): a focused field, button, link, select or summary
  keeps its keys, and so do the side and the popover, which are outside the screen. Until the review of 062 the
  terminal took every key off a field, so Enter on a focused board row typed into the shell, and the popover's `Esc`
  also reached the agent and interrupted it. Arrows, Esc, Tab, Enter and Ctrl+key go through `physical()`, a printable character without Cmd or
  Ctrl as text; Cmd shortcuts, bare modifiers, dead keys and composition stay the system's. A hardware `keydown`
  exists only with a hardware keyboard, so this never opens the on-screen keyboard on a touch-only device. It takes
  Tab and Enter only once the focus has left the controls, on the page or the grid.
- **Cmd+Return or Ctrl+Return sends in the chat** (`sendsOn`), Return still adds a line (`design/chat/answering.md`).

## Pointer

- **`html.pointing`** (`src/lib/pointer.ts`): on while a mouse, trackpad or pen moves or presses, off at the next
  finger. With it, everything with a pressed state shows `--hover` under the pointer (primary and danger buttons
  brighten instead, a link fades to 85 %), and buttons, links, summaries, selects and labels show `cursor: pointer`
  (always, harmless under a finger). Rejected: `@media (hover: hover)`, false on an iPad with a trackpad, whose
  primary pointer is still touch; `any-hover`, true there, which leaves a hover stuck after every finger tap.

## The popover

- **In a wide window the close confirmation is a popover** (`Sheet`'s floating mode, `src/lib/ui/popover.ts`): a
  `Glass` card with its four corners rounded, 360 px wide (never wider than the window less 24 px), under what opened
  it and left-aligned to it, or above it when there is no room below, kept 12 px inside the window; centred with no
  anchor. No veil: the layer behind is transparent and a tap on it cancels. It rises in and fades out like a card.
  It is placed again on every resize and on every scroll (in capture, so the side's own scroll counts), since a
  trackpad's or a wheel's scroll goes through the clear layer and moves the anchor. `Esc` cancels, in both modes, and
  goes no further; Tab stays among its own buttons (`cycled` in `popover.ts`), or on the dialog itself while it has none to take it (both rest while it checks again), and on closing the focus goes back to
  what had it before, the row or `Close agent`. Narrow, it is the bottom sheet it was.
- **The keys are heard on the document while a sheet or the drawer is open** (#96, `src/lib/ui/modal.ts`: `hold`,
  `watchModalKeys`, `modalKey`): one `keydown` listener on the document, in capture, reads `document.activeElement` at
  each key, so `Esc` and Tab work wherever the focus is. Before, they were heard on the dialog only: while it checks
  again both buttons rest, and Chromium drops the focus of a button disabled under it to `body`, outside the dialog,
  so the keys never arrived and Tab left for the page behind. In capture, `Esc` also reaches nothing behind the
  modal. `Sheet` and `Drawer` share it, with the focus taken on opening and given back on closing. The issue's two
  other fixes were not needed: `aria-disabled` buttons, which stay focusable but would need every press guarded, and
  focusing the dialog again when a button rests, which the document's listener makes moot.
- **Only the screen that asked shows the confirmation**: in two panes the board and the chosen agent's screen are both
  mounted with the one `CloseAgent`, so each one's ask names it (`ask(row, 'board' | 'agent')`, `askedBy`,
  `confirmingFor`), kept by the ask's ticket, and each screen shows only its own. Before the review of 062 both showed
  every confirming pane, so closing the chosen agent from either side opened two dialogs. Its anchors: the board's row, the chat's
  `Close agent`. "Sheets and menus" of the task is this one: it is the app's only sheet, there are no menus, and the
  native `select`s already open as system popovers on an iPad.

## Checked live

- **iPad Pro 13-inch (M5) simulator, iOS 27.2, landscape (1376 pt), Xcode 27.2, Tauri 2.12.5, the demo, 2026-11-25**,
  driven by the throwaway XCUITest that takes the store's iPad set: two panes, the board on the left with the chosen
  row marked, the chat on the right in its 760 px column with no back button and its bar across the pane, a subagent's
  row, the terminal in the detail with `Full width` and `Fit to this screen` in its bar, a diff and the files' tree at
  the pane's width with their back buttons, and Start in its 520 px column. The iPad's floating shortcut bar, shown
  while a field has the focus with a hardware keyboard, counts as a keyboard: the side followed the visual viewport,
  and the page scrolled so that Start's sticky bar left the view until the field lost the focus, as a phone's keyboard
  does on that screen.
- **Not checked live yet**: portrait, Split View and Stage Manager crossing 720 px, the terminal's `Full width` and
  `stty size`, typing with a hardware keyboard into the terminal and Cmd+Return in the chat, the pointer's hover,
  the popover and `Esc`, an iPhone in landscape, and an Android tablet (`pixel_tablet` emulator). Unit tests cover
  their logic; these need a person at the simulator or the device.

## Limits

- Closing an agent from the board with a pointer: the swipe is touch-only and the long press Android's; `Close agent`
  on the agent's screen covers it.
- No resizable side, no third pane, no keyboard shortcuts to navigate, no right-click menus.
