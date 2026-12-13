# Wide windows

A topic of [Look](../look.md): the iPad and Android tablets (task 062, issue 71), two panes, the sidebar and its rail
(#94), foldables, the widths of the screens, the wide terminal, a hardware keyboard and a pointer, the close
confirmation as a popover.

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
- **Room for the sidebar from 1,000 CSS px** (#94, `ROOMY`, `roomy`, `Layout.roomy`, read from the same `innerWidth`
  as `wide`): 1,000 is the sidebar's 260, the narrowest board's 320 and the detail's 420. `navOf(split, roomy,
  folded)` gives the menu's form: `drawer` in one pane, `sidebar` in two with room unless the person folded it, `rail`
  otherwise. `html.sided`, beside `html.split`, marks the sidebar, toggled in the same effect.
- **The pane's tokens** (`tokens.css`, ours, not gpui's): `--rail` (72 px) and `--sidebar` (260 px), each plus the
  left safe area; `--nav` (`0px`), the menu column's width; `--side` (`clamp(320px, 36vw, 420px)`), the board's;
  `--pane-left` (`0px`), `--pane-width` (`100vw`) and `--pane-safe-left` (the left safe area). `html.split` sets
  `--nav` to the rail, `--pane-left` to the menu column plus the board, `--pane-width` to the rest and
  `--pane-safe-left` to `0px`; `html.split.sided` sets `--nav` to the sidebar and narrows the board to
  `clamp(320px, 32vw, 380px)`. On the root itself, so `--gutter` and `--gutter-form`, computed from `--pane-width`,
  follow. `body` drops its left padding there: the menu column pads the safe area, so `--side` no longer carries it.
  At 1,180 px these give the board 420 beside the rail and 378 beside the sidebar (the mockups: 420 and 380). Fixed
  layers that assumed the whole window start at `--pane-left`: the toasts, the terminal's screen and the chat while
  the keyboard is open.

## The side and the detail

- **The side**: an `aside`, fixed right of the menu column (`left: var(--nav)`), full height, its own vertical scroll
  (`overscroll-behavior: contain`), a 1 px `--border` on its right, holding the connection bar while it tells
  something (fixed at its top, as wide as the side, `:global(html.split) .connection`) and the board exactly as on the
  phone. While a keyboard covers part of the
  window it follows the visual viewport (`Keyboard`), so the chat's keyboard does not push it away.
- **The detail scrolls as the document**, not in a box of its own: the chat's header, thread and composer and every
  `NavBar` depend on the document's scroll (`window.scrollY`, `position: sticky`, the thread's scroll to the end);
  moving them into a scrolling box would rewrite them all. So `.page` only moves right by `--pane-left`. Rejected:
  two scrolling boxes, as Mail's split view.
- **The side replaces the detail, the detail stacks**: in two panes a row of the board, the board's `Start` and the
  picker's ⓘ, `Scan again` and `Add machine` `settle` their route over the base (`side` in `App`), so tapping rows swaps the agent on the right
  and the stack never grows behind them; what the detail opens (the terminal, the workspace, a subagent) is pushed
  as on the phone, so a subagent opened from a chat still goes back to its parent. In one pane they push as before.
  So a machine's screen or Add machine opened in two panes no longer returns to the agent under it: its row is one tap
  away.
- **The menu in two panes is a column of its own**: see The sidebar and its rail.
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

## The sidebar and its rail

Issue #94, mockups `Wide.png` and `WideRail.png` (an iPad of 1,180 × 820 pt), measured pixel by pixel.

- **Three columns in two panes**: the menu column, the board, the detail. The menu column is the **sidebar** (260 pt,
  the drawer's content always in sight) or the **rail** (72 pt, icons and badges); each has a 1 px `--border` on its
  right and the ground `--menu` (`#15171b`, the drawer's `--panel` over `--glass` as one flat colour, measured on the
  mockups; a token because the rail's badges ring themselves in it, which the drawer's two-layer gradient cannot
  give). The board is 380 pt beside the sidebar and 420 beside the rail, as the mockups draw it. On `menuable`
  routes only, as the drawer was, so not over `no-machines`.
- **`SideMenu`** (`src/routes/menu/SideMenu.svelte`) holds the menu in its three forms: the column in two panes, and
  `Drawer` in one pane or over the rail. The column follows the keyboard's visual viewport as the side does. It comes
  first in `App`'s markup, so first in the tab order.
- **The column's button** (`panel-left`, 20 px, `--accent`, top right of the sidebar, centred on the rail) and
  **⌃⌘S** (`src/lib/menuKey.ts`, `togglesMenu`, `watchMenuKey`: a `keydown` on the document in capture, prevented on
  a match, so the terminal's stray keys never type it) do the same, `menuToggle(steered, foldable, cover)`: from
  1,000 px they fold the sidebar to the rail and back (`layout.toggleFolded`); from 720 to 999 px, where the sidebar
  has no room, they open the drawer over the window (the full menu, labels and usage lines, as Mail's sidebar does in
  portrait) and close it; in one pane they open and close the drawer. Nothing while the picker is open (its anchor
  may be the card that folding removes). An open drawer shuts when the window widens to the sidebar.
- **The choice is kept while the app runs** (`Layout.folded`, as `Full width`): narrowing below 1,000 px and widening
  again brings back what the person chose. Lost when the system ends the app.
- **The rail** (`src/routes/menu/Rail.svelte`): the machine as an 8 px tone dot in a 32 px `--raised` box with an
  `--edge` line, a button to the picker named with the machine and its state for readers (`machineLabel`); a 32 px
  `--border` rule; one 48 px button per entry of `ENTRIES`, 6 px apart, the current one on `--selected`; badges
  centred on the icon's top right corner, 16 px, ringed 2 px in `--menu`: the count of agents that need the person
  in `--waiting` on Agents, the failed scheduled entries in `--failed` on Scheduled. No count on TODO or Bots (the
  mockup has none), but readers hear them (`, N to do`, `, N bots with new messages`, #92), as they hear every label. It never folds further.
- **The ring** (`src/routes/menu/UsageRing.svelte`): at the rail's foot, the highest usage of the machine's accounts
  (`highest(footerLines(…))`), 28 px, its arc from 12 o'clock, `--accent`, `--waiting` from 80 %, its percentage
  under it; a button to the Usage screen, since the rail has no `All limits`. Nothing before a read or without
  limits.
- **The sidebar** is `Menu` and `UsageFooter` as the drawer draws them. The mockup's entries are 44 pt and its footer
  has no `All limits ›`; the code keeps 48 and the link, the only way to the Usage screen.
- **The picker** opens under what opened it: the sidebar's card or the rail's machine (`Menu`'s card hands itself to
  `onmachines`), centred from the drawer's card.
- **The connection bar shows over the board only while it tells something** (`tells`: any state but `connected`, or
  the demo, with `Leave demo`), without the menu button; connected, the card and the dot say it, as the mockups have
  no bar. The board then moves down under it (`below`), as the bar already grows on a phone.
- **No tip in two panes**: it points at the bar's menu button, which two panes no longer have, and the menu is in
  sight.
- **Entries still settle in the detail** with the board beside them, as two panes did before.
- Rejected: keeping the fold on disk (`localStorage` would be the app's first web storage, and `machines.json` is the
  machines', as the tip's note already rejects); a rail that folds away entirely; the rail as a mode of
  `Menu.svelte` (#92 edits its entries at the same time, and the rail draws whatever `ENTRIES` lists, Bots
  included); the bar always over the board (it only repeats the card while connected); swapping the board for an
  entry's screen.

## Foldables

- **Two panes by width, as any window**: an unfolded Galaxy Z Fold or Pixel Fold reaches two panes when its window
  is 720 px or wider. Chrome DevTools' device list gives a Galaxy Z Fold 5 690 px in its natural orientation, so it
  stays one pane until rotated; the newer ones are listed at 744 and up. None was measured on a device. `WIDE` stays
  720 (320 + 400).
- **`density` in the activity's `configChanges`** (`AndroidManifest.xml`): the cover and inner screens may differ in
  density, and Android's foldables guide says to declare it; `screenSize`, `smallestScreenSize`, `screenLayout` and
  `orientation` were there. So folding and unfolding never recreates the activity, and the page, with every state,
  lives on.
- **No hinge avoidance**: the web's two ways to know about a hinge, the Viewport Segments API
  (`horizontal-viewport-segments`, `env(viewport-segment-*)`, `viewport.segments`) and the Device Posture API, are
  both switched off in Android's WebView, which Tauri uses: Chromium's `android_webview/browser/aw_field_trials.cc`
  disables `kDevicePosture` and `kViewportSegments` (read on `main` and at the tags 138.0.7204.63 and 160.0.8195.35,
  2026-12-13). MDN's table says WebView has Viewport Segments; the source contradicts it. Chromium reports a fold only
  when it separates the window (a book half-open, a dual-screen phone); a flat unfolded phone has no hinge to avoid.
  iOS has no foldable.
- **The native route, for a follow-up**: Jetpack WindowManager (`androidx.window:window` 1.5.1, `WindowInfoTracker`)
  in a Kotlin plugin of our own that dispatches the fold's bounds as an event, as `keyboard` does. It waits because
  nothing compiles that Kotlin in CI (`design/architecture/plugins.md`) and it needs a foldable emulator to try.

## Widths

- **Reading screens keep a centred column of at most 760 px** (`--column`): `Workspace`, `Issues`, `Issue` and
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
- **The iPad's shortcut bar is a cover, not a keyboard** (#97): it takes 55 to 70 pt from `visualViewport` while a
  field has the focus, and iOS pans the page over it as over a keyboard. It moves the layout as any cover does (the
  side, the menu column, the connection bar, the chat's column and the terminal's row sit above it), it never counts
  as `open` (`GAP`, Terminal › Typing), and since #97 no screen loses its `NavBar` over it (`design/look.md` ›
  `NavBar`). Rejected:
  - ignoring covers of 100 px or less: iOS pans the page all the same, so the fixed parts would be left behind and the
    composer and the row of keys would sit under the bar;
  - hiding the bar from the `keyboard` plugin (emptying the content view's `inputAssistantItem`): it takes the
    system's shortcuts from people who use them, and could not be tried in #97's run;
  - undoing the pan with `scrollTo`, rejected for the chat already, and the pan is the visual viewport's, not the
    page's scroll;
  - each form as a fixed column with its own scroller, as the chat: a rewrite of every screen for one bar.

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
  does on that screen. Since #97 the bar follows the visual viewport too (Hardware keyboard), not checked live.
- **Not checked live yet**: portrait, Split View and Stage Manager crossing 720 px, the terminal's `Full width` and
  `stty size`, typing with a hardware keyboard into the terminal and Cmd+Return in the chat, the pointer's hover,
  the popover and `Esc`, an iPhone in landscape, and an Android tablet (`pixel_tablet` emulator). Unit tests cover
  their logic; these need a person at the simulator or the device.
- **Not checked live, the sidebar and its rail** (#94): iPad landscape (1,180 and 1,376) against `Wide.png`, the
  button and ⌃⌘S folding to `WideRail.png` and back, the picker under the card and under the dot; iPad portrait (744,
  820, 1,024): the rail below 1,000 and the drawer from its button, the sidebar at 1,024, the detail's width at 744
  (352 px); Split View and Stage Manager across 720 and 1,000, the choice coming back and an open drawer closing when
  the sidebar appears; a phone in landscape, the rail beside the notch, scrolling when short; a lost connection and
  the demo in two panes, the bar over the board; the ring against the footer's top line; VoiceOver on the rail; ⌃⌘S
  in the chat's field and over the terminal (whether iPadOS hands the key to the page); a foldable folding and
  unfolding with a chat open.
- **Not checked live, the bar over a keyboard** (#97): the run could start no simulator or device. To check: on an
  iPad, simulator and real, in landscape and portrait, with a hardware keyboard (the shortcut bar) and without (the
  on-screen keyboard), focus Start's `Prompt` and a field lower in the form: `‹ Agents` and `Start` stay at the top
  and the side and the menu column stay whole; on an iPhone, Start, Add machine, a machine's form and the issues'
  search with the keyboard open, also after scrolling the form; the chat and the terminal with the keyboard open, in
  one pane and two, as before; an Android phone and tablet, unchanged.

## Limits

- Closing an agent from the board with a pointer: the swipe is touch-only and the long press Android's; `Close agent`
  on the agent's screen covers it.
- No resizable side or sidebar, no fourth column, no keyboard shortcuts to navigate but ⌃⌘S for the menu, no
  right-click menus.
