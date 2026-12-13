# Scheduled work

cornercase's queue on the phone (#106): what it will start, what failed, its routines, and the runs started today; a
failed entry run again, a routine paused or resumed, a run's result read. Code: `crates/core/src/cli/queue.rs`,
`crates/core/src/demo/scheduled.rs`, `src-tauri/src/commands/scheduled.rs`, `src/lib/scheduled.ts`,
`src/lib/scheduled.svelte.ts`, `src/lib/scheduledRun.svelte.ts`, `src/routes/scheduled/`,
`src/routes/board/ScheduledRow.svelte`.

## What is read

- **The app feed, not `queue list`**: the `Store` already follows `status --app --follow --json`, and upstream's
  `design/queue.md` says the feed's `queue` is "as `queue list` has them" (one `listed()` serves both). Checked on
  0.14.30: the same keys. The feed is pushed on every change, so the screen, the menu's `1 failed` and the board's
  failed rows stay live with no command, timer or polling. `queue list` is never run. Rejected: polling
  `queue list --json`, which would cost a `cornercase` run per tick for what the feed already says.
- **Read from an entry**: `id`, `at`, `label`, `agent`, `state`, `pane`, `server`, `reason`, `repeat`, `paused`,
  `flow`, `routine`, `next`, `started`, `result_at` (only whether it is there), `unsent`, `wait`, `place.project`,
  `place.bot`, `waiting.position`, `waiting.why`, `there.machine`. **Not read**: `prompt`, `command`, `accounts`
  and the rest; the prompt stays in the core and never reaches the WebView. Read leniently, as the other answers:
  an element of the wrong shape is skipped, the others kept.
- **A bot's entries are left out** (`place.bot`), as upstream's own Queue modal leaves them out. Bots (#92) does not
  list them either: it shows the bots and their chats, and a bot's routines are left out there too ([Bots](bots.md)
  › Left out).
- **The project's name** is the session's project whose path matches, its custom name first (as the board names
  it), else the path's last segment.
- **`Store::scheduled`** reads the last app line with the session in one lock; it is the app feed's first reader.
  The shell sends `scheduled-changed` (the machine and the entries, `null` before the first app line and after a
  restart) when the feed or the session changes them, and the `scheduled` command for the first load.
- **Times cross the bindings as `u32`**: specta exports `f64` as `number | null`, and no `i64` crossed them before.
  Unix seconds fit in `u32` until 2106.
- **The fixtures** (`crates/core/tests/fixtures/control/queue/0.14.30/`) are 0.14.30's shapes with made-up values,
  never copied from a real queue: `app.json` (every kind of entry, a bot's included), `show.json`, `show-none.json`.

## Where an entry shows

- **Failed**: `failed` or `missed`, while it stands: a one-off entry always, a run only while it is the latest run
  of its routine (by `started`, else `at`, ties by `id`). Older failed runs are history and show nowhere, so a
  routine that failed last night and ran well this morning shows nothing failed. `missed` sits here too: it did
  not run, which is what the user needs to act on.
- **Next**: one-off entries `pending` or `starting`; the timed ones by time, then those that wait for room by their
  place in line.
- **Routines**: entries with `repeat`; by the next time, the paused ones last.
- **Started today**: one-off entries `started`, `kept` or `removed` whose start falls on the phone's today. A
  started entry of another day is left out.
- Times are shown on the phone's clock; a repeat's clock is the one of the zone the routine was made in, shown as
  cornercase wrote it.

## What it does

- **`Run now`** sends `queue run <id>` for a failed one-off entry, and `queue run <routine>` for a failed run, as
  upstream's Queue modal does (a run is never restarted, a routine is). A run whose routine is gone cannot run, so
  it has no button. Rejected: restarting a failed run by its own id, which cornercase refuses.
- **Pause and resume** come from a sheet opened on a routine's row (the app's pattern for a row's action, as
  closing an agent): the mockup draws no control for them. `queue pause` or `queue resume`; the sheet closes at once.
- **Through the ordered queue**: run, pause and resume change the machine, so they go through `requests` as the
  other actions, and an unanswered one says cornercase did not answer. `queue show --json` only reads, so it goes on
  the transport directly, as `usage`.
- **Busy until the feed answers**: an entry stays busy after its command succeeds until the next list arrives, so
  the button does not come back before the row moves. A list that arrived while the command was on its way frees
  it at once (a generation counter), so a fast feed cannot leave it busy for good.
- **`Open`** on a started run opens the agent's chat while its pane is an agent of this boot (`server` equal to the
  session's `boot`, not on a linked machine); otherwise the run's result from `queue show <id> --json` (`Shown`:
  `started`, the result with its agent, branch and pull request, or the `note` saying why there is none). The
  `started` time was added to `Shown` for the screen's `Started 09:00`.
- **One row for every list** (`src/routes/scheduled/EntryRow.svelte`): an emblem or a mark on the left, the title
  and its line, and a right column. On the Scheduled screen a started run's dot sits in the emblems' 30 px column,
  centred, so every title of the screen starts at the same place; the board's failed row is the same component in
  its `dense` form, with the agent row's 14 px dot column and a one-line 13 px time. Rejected: a second row for the
  board that copied the first.
- **A routine's row says it opens a dialog** (`aria-haspopup="dialog"`): nothing on the row shows that `Pause` and
  `Resume` are behind it, so VoiceOver and TalkBack announce it. The other rows open screens, not dialogs.
- **The board** lists each standing failed entry at the end of `Waiting` (Board › Failed scheduled entries); the
  menu notes `N failed` beside `Scheduled`.

## Rejected and left out

- A `Screen` field for the entries: they come from their own event, as the agents do.
- Guessing whether an entry came from an issue from its label, and a `queue show` per row for a one-line summary
  (upstream gaps).
- Adding an entry comes from Start (#107, [Starting later](starting-work/later.md)), which lands here once it is
  scheduled.
- Left out: editing and removing entries, `first`, `clear-started`, the run's conversation, a bot's routines.

## Not checked live

No simulator or device ran in this task: the screen, the sheet, the menu's note and the board's row were checked by
the component tests and the demo's tests only. No command that changes a queue was run against a real machine.
