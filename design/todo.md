# TODO

The connected machine's TODO list (#91): the menu's `TODO` entry and its screen, where an idea is read, added,
checked off, put back or edited, or started as an agent's prompt. Code: `crates/core/src/cli/todo.rs`, `Store::todos`,
`src-tauri/src/commands/todo.rs`, `todos-changed` in `src-tauri/src/events.rs`, `crates/core/src/demo/todo.rs` (and
`demo/data/todos.json`), `src/lib/todo.svelte.ts`, `src/routes/todo/`. Editing: #177.

## What is read

- **The app feed's `todos`**, not `todo list --json`. Every line of `status --app --follow --json`, which the `Store`
  already follows, carries upstream's `AppState.todos`, built by the same `todo_items()` that answers `todo list`.
  Upstream: `src/control/todo.rs`, `src/control/app_state.rs`, `src/todo/mod.rs`, `design/todo-panel.md`, at
  `735b7169` (0.14.31); the installed 0.14.30 prints the same keys. Read: `id`, `text`, `done`, leniently, as the other
  answers (no `todos` or not a list is an empty list, an element that is not an object is skipped).
- **Why the feed**: the list is live with no new command or stream (an idea added at the desk shows on the phone, a
  check made on the phone moves when the machine says so), the menu's count comes for free, and it is what upstream
  asks of a client that wants an idempotent check: read `done` in the app feed and send `done` only for a pending
  item. **Rejected: `todo list --json`**, a one-shot read that would need its own refresh (a timer or a pull) to see
  what changes on the machine, and would duplicate what the feed already brings.
- **`Store::todos`** reads the last app line: `None` before it comes and after a restart (`Shared::forget`), the
  list otherwise. `Store::app` stays a `Value` for the keys later tasks read.

## What is sent

- **`todo add -- TEXT`**: `--` first, so a text that starts with `-` is not read as an option, and the text as one
  argument (cornercase joins words with a space and cleans the text itself: control characters to spaces, trimmed,
  a blank one refused with `the todo needs a text`). The id it prints is dropped: the feed brings the item.
- **`todo done ID` only for an item the feed shows pending**, since upstream's `done` is a toggle ("Check an item
  off, or back on"); **`todo undone ID`** to put a checked one back, idempotent, behind the feature `todo-panel`.
- **`todo edit -- ID TEXT`** (#177), the text as one argument after `--`, as `add`'s, behind the feature `todo-panel`
  too.
- **Through the ordered queue** (`reach::ask`), as `changes viewed` and `mark`: quick writes whose order matters, so
  an add and the check that follows run in the order they were tapped. Recap and Usage avoid the queue only because
  they can wait minutes.
- **Contract**: the operation `todo` and the feature `todo-panel` are required (Connection › Contract). Both are in
  `0.13.19.json`, older than any server the app accepts, so neither has a `SINCE` entry.

## In the app

- **`todos-changed { machine, todos }`** goes out on a `Change::App` when the list differs from the last one sent,
  as `agents-changed`, so the app line's other keys (`revision`, `queue`, …) cross no IPC. **`todos(machine)`** is
  the getter read once when the state is made, for a mount or a hot reload over a running `Store`; an answer older
  than an event already seen is dropped. **It names its machine and answers `null` for one that is not the active
  one** (code review of #91): on a switch the state of the new machine is made while `connect` still runs, so a
  getter without it could hand the old machine's list to the new one, and nothing would replace it until the new
  machine's first app line. Rejected: the machine in the answer, which would cross the old list for nothing.
- **One `TodoState` per shown machine**, made in `App.svelte` as Recap's. Its `draft` and its fold live there, not in
  the screen, so Start and back leave them as they were; a new machine starts folded with an empty field.
- **The box turns at once** (an optimistic mark per item, the pattern of `ChangesState.mark`): a failure takes the
  mark back and tells the reason in an error toast; a success keeps it until the next list, which drops the settled
  marks; a second tap replaces the first. The marks' bookkeeping (`unsettled`, `settled`) is shared with the viewed
  mark in `src/lib/marks.ts`. **A checked item's box rests while it is put back** (`settling`: the feed shows it
  checked and the mark says pending), so a second tap cannot send `done` to an item the machine still has checked,
  which `done`'s toggle would leave pending if the `undone` failed (code review of #91); once the `undone` fails the
  box can be tapped again, and once the feed moves the row it is a pending item. **The row moves only when the feed says so**: cornercase moves a checked
  item to the end of the list and an un-checked one to the end of the pending ones, and the next app line shows where
  it went. Rejected: moving the row on the phone, which would jump twice when the order differs.
- **`▶` opens Start with the item's text in `Prompt`** (`start`'s `prompt`, pushed over TODO in one pane and two,
  so Back returns to the list). It does not check the item off, and it is not `todo send`, which types the item into
  a running agent (Left out).
- **A tap on an item's text edits it in place** (#177), as upstream's panel, a pending item or a checked one: the row
  becomes a field (`TodoEdit.svelte`) with the text and the caret at its end. Return or leaving the field saves, `×` or
  a hardware keyboard's `Esc` cancels; opening another item saves the open one first. A blank or unchanged text sends
  nothing and leaves the item as it was. Rejected: a `Save` button beside `×`, since the keyboard's own key saves and the
  row has room for one button; a sheet, for one line of text.
  - **The new text shows at once** (`#texts`, the marks of `marks.ts`) and gives way to the list that brings it, or to the
    next one after the answer, as a check does. A failure says why in a toast, since the user may be on another screen,
    and opens the field again with what was typed, unless another item is being edited by then. It does not take the
    focus: the next words belong to whatever the user is typing in. One that comes after a newer save of the same item
    says nothing, and the newer one stands.
  - **A text that changed on the machine meanwhile is not replaced without asking** (code review of #177): the save stops,
    a toast says so, the field stays with the draft and a second save goes. The first version let the last one win, but
    the same number can also be another item: cornercase numbers its items anew when it restarts, and a machine paired
    again starts over without the `todos: null` that closes the field. `todo edit` has no precondition (Upstream gaps).
    An item that goes meanwhile closes the field with a toast, and so does a restart.
  - **The row stays in its list while it is edited**, though the item is checked off meanwhile, and its text rests while a
    check of its own is on its way: moving, the row would take the field and its focus along.
  - **While not connected** the field stays open with its draft and nothing is sent; once connected, Return or leaving
    it saves (`closed` lasts only until the field had time to go).
  - **What counts as leaving**: the focus going out of the row. `Tab` to `×` stays in it, so a hardware keyboard can cancel.
    A Return that accepts an input method's word is not a save (`composes`, shared with the terminal's typing).
  - **Leaving the field saves after the tap that left it** (`setTimeout`): saved during the press, the field shrank back
    to its row, the rows under it moved up, and the tap on one of them was lost (seen in Chromium). A mouse's slower
    click can still miss a row that moved. A field closed by Return, `Esc` or `×` ignores its `blur` (`closed`):
    Chromium sends one as the field goes, and after a failed save it saved the field that had just opened again, over
    and over. The field stays open when the whole window loses the focus
    (`document.activeElement` is still the field), so switching apps saves nothing half typed.
- **The menu's count** is the feed's pending items, not the optimistic marks, plain in `--muted` with
  `, N to do` for readers (`todoText`), as `Drawer.png` draws it; none at 0.
- **The entry's place**: last, after `Scheduled` (#106), so the menu reads `Agents`, `Recap`, `Scheduled`,
  `TODO`, `Drawer.png`'s order, with `Bots` second since #92 ([Bots](bots.md)); `menued` and `entryOf` know it through the same table as
  Scheduled's (`SCREENS` in `src/lib/menu.ts`).

## How it shows

- **The screen** (`Todo.png`): the connection bar, `TODO`, the field `Add an idea…` with its `+` inside the box
  (`SearchField`'s focus ring), the pending rows (a 22 px ring, the text wrapping, `▶` as Lucide's `play`), the fold
  `Checked off · N` right under the last rule and the foot at the bottom of the screen with `▶` drawn as the icon, filled
  as the mockup's, since U+25B6 can draw as an emoji. A row is 52 px with its padding (`border-box`, 4 px above and
  below the 44 px controls) and its rule, as the mockup's (UI review of #91). Each row has its rule across the whole width.
- **The fold hides every checked item**: the mockup draws `Checked off · 3` folded (chevron right) and still shows
  one checked row under it; the issue says the checked ones are folded under their count, so the row it draws is
  read as how a checked row looks once unfolded. The chevron turns down when unfolded (Look: what unfolds in place
  keeps its chevron on the left).
- **States the mockup does not show**: `Getting the list…` with the spinner before the first app line; nothing
  under the field while not connected and never read, since the bar says why; Start's sentence while not connected,
  with the last list kept, the field editable and `+`, the boxes and `▶` resting; `Nothing on the list yet.`;
  `Nothing left to do.` over the fold; `+` resting on a blank field and spinning while an add runs, the field keeping
  its focus (`mousedown` prevented, as `SearchField`'s Cancel); an add that failed says why under the field as an
  alert and keeps the text; a pending row ticked in place hides its `▶` but keeps its room.
- **A route settled over the board** (`{ name: 'todo' }`), a screen of the menu as Recap: the menu's bar, no back
  button, the edge swipe opening the drawer (Look › Navigation). In two panes it is the detail.

## The demo

- `demo/todo.rs` answers `todo add [--] TEXT…`, `todo edit [--] ID TEXT…`, `todo done ID` and `todo undone ID` by
  upstream's rules (cleaning, the blank refusal, the new id after the largest, the moves, `there is no todo N`), and
  its app line carries the list, so a change reaches the phone through the same stream. The sample
  (`data/todos.json`) is the mockup's five ideas and three checked ones in the same fictional projects. Anything else of `todo` has no answer.

## Left out

- `todo send` into a running agent, and checking an item off when an agent is started from it.
- Removing, reordering and clearing items (`rm`, `move`, `clear-done`, `restore`), swipes on a
  row, pull to refresh.
- Another machine's list, notifications, a count on the board or the app's icon.

## Not checked live

This task ran no simulator or emulator (the machine was shared): the screen against `Todo.png` on a phone and in
two panes, the keyboard's Enter adding and keeping the focus, the menu's count against `Drawer.png`. No live
`todo add`, `done` or `undone` was sent to a real server, since that would write to the developer's own list:
`todo add -- TEXT` through `/cli` (clap's standard `--`, the form the app already sends before a flow's name, an
issue's key and a file's path) and how fast a real server's app line follows a change are unverified. The sizes
were read from the mockup by eye.

Editing (#177) was tried in a phone-sized headless Chromium with a fake machine: the tap, Return, `Esc`, `×`, a tap on
another item, a failure and an item that goes. `todo edit -- ID TEXT` was run against cornercase 0.14.35 with an id that
does not exist, which it refused by that id. Not tried on an iPhone or on Android: the keyboard coming up on the tap,
and its `Done`.
