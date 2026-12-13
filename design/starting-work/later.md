# Starting later

A topic of [Starting work](../starting-work.md): scheduling an agent, an issue or a flow for later from Start, through
cornercase's `queue add` (#107). Code: `crates/core/src/cli/queue/add.rs` (the argv), `src-tauri/src/commands/scheduled.rs`
(`queue_add`), `src/lib/startLater.ts` (the chips, the times, the hints), `src/lib/startLater.svelte.ts` (`StartLater`,
the checks and the send), `src/routes/start/When.svelte`, and the demo's `crates/core/src/demo/scheduled/add.rs`.
Upstream's `queue add` was read on `main` (`usecornercase/cornercase-terminal` at `735b7169`, 0.14.31:
`src/cli/args/queue.rs`, `src/cli/queue.rs`, `src/queue/clock.rs`, `src/app/control/queue*.rs`, `design/queue.md`,
`design/queue/routines.md`, `design/queue/free.md`) on 2026-12-13, and every argv below was tried against the installed
CLI (0.14.30) with a wrong `--boot`, which makes cornercase refuse before acting (exit 4 accepts the argv, exit 2 is clap's
or the CLI's refusal), so nothing was added to any queue. The mockup is `navigation/StartLater.png` (the `mockups` branch).

## When

- **`When: Now · Later`** at the end of both forms, under a 1 px rule (`--border`), with its label in `Labelled`'s style
  and `Segmented`. It opens on `Now`, which leaves the form as it was: the same fields, the same `Start` and the same
  argv of `start`, `start --issue` and `flow run`. `Later` shows the chips, a hint line, on Start's `Agent` the `Repeat`
  switch, and turns the button into `Schedule` (`Scheduling…` with the spinner while it sends).
- **Five chips**, as the issue lists them: `In 2 h`, `Tonight 22:00`, `When Claude resets`, `When a machine is free` and
  `Pick a time…`; `In 2 h` is chosen when `Later` opens (the mockup's `When Claude resets` is read as an example state).
  They cover what a phone user reaches for: a short delay, tonight, after the limit resets, when the machine has room, and
  any time. `Tonight 22:00` reads `Tomorrow 22:00` once the phone's clock is at or past 22:00.
- **The hint** says what the chosen chip means, on the phone's clock (`Starts at 16:40.`, `Starts tomorrow at 00:40.`,
  `Starts in 5 h 20 min.`), spans as the mockup writes them (`40 min`, `2 h 10 min`, `1 d 3 h`). The chips' group is
  `aria-describedby` it. A 30 s clock keeps it current, as Scheduled's.
- **A chip that cannot apply rests** (`disabled`, 40 % opacity) in its place, so nothing moves under the finger; if the
  chosen one stops applying, the first usable one is taken (`chosen`). Rejected: hiding them, which moved `Repeat` and
  the button as the switch flipped.
- **What gives way moves the control up**: turning `Later` on swaps `Model` (and the issue's `Your words`) for a
  one-line note, and `Repeat` swaps `Own worktree` and `Branch` for one; all sit above the control just tapped, which
  moves up by 40 to 150 px (WKWebView has no scroll anchoring). Kept as planned for #107, against the chips' own rule
  of resting rather than hiding, since a field that cannot be sent should not stay to be filled; noted by the UI
  review, a choice for later (the notes could take the fields' height, or the fields could rest with a note).
- **Chips are 44 px tall**, not the mockup's 33 pt (Look: every control at least 44 px), with `--edge`, the control's
  radius and 15 px `--soft` text; chosen, `--accent` edge on `--accent-soft` in `--text`, as the question's open tab.
- **`Pick a time…`** opens a `Time` field under the chips, `datetime-local` (with `Repeat`, `time`), whose error line
  carries `Choose a date and a time`, `Choose a time` or `Choose a time in the future`. Before a `Schedule`, the hint
  asks for the value (`Choose a date and a time.`, `Choose a time.`) or says `That time has passed.`; once the field
  shows its error, the hint is empty while that error still describes the time, so the same words never show twice,
  one under the other (UI review of #107). `Repeat` clears the error, as another chip does, since it changes what the
  field asks for (a date and a time, or a time of day); a time changed into another mistake keeps its error until the
  next `Schedule`, as any field, and the hint says the new one.
- **The section's rhythm**: 4 px more between `Now · Later` and the chips (about 16 px, the mockup's 17 pt), and 16 px
  under the section, so with the form's 8 px gap the button sits about 24 px under it, as under the prompt's error
  line before and as in the mockup, also on `Now`.

## The argv

- `queue add` · the time · `--agent=` · `--flow=` · `--workspace <id>` or `--project <id>` · `--issue=` and `--source=`
  · `--worktree=` (only a branch other than the issue's) · `--prompt=` · `--account=<agent>=<account>` each · `--boot <boot>`.
  Empty values add no word; every value goes after `=`, so one that starts with `-` is not taken for an option (Starting
  an agent). No `--json`: the answer, the new id, is not read; the entry shows in Scheduled through the app line.
- **`--boot` with every add**: the workspace and project ids are the form's boot's, and an entry on whatever has that id
  after a restart would sit unseen until it runs; with it, cornercase refuses (exit 4) and the form shows why.
- **Through the ordered queue**, as every command that changes the machine: `--at "claude reset"` makes cornercase run
  its usage probe and an issue makes it read the tracker before it answers, and the queue waits for those as it does for
  `start --issue`. A refusal keeps everything typed and shows cornercase's reason over the button; `Unanswered` says it
  may have been scheduled and to look at Scheduled before trying again; nothing sends twice (`form.sending`).
- **One-off times go as a delay**, `--at=in <N>m`, N the minutes to the time on the phone's clock, rounded up: cornercase
  reads `--at 22:00` on the clock of the CLI's zone, and through `/cli` the CLI runs on the machine, so a phone in
  another zone would schedule at the machine's 22:00 without a word (upstream gaps). `In 2 h` goes as `in 2h` and the
  reset as `claude reset`, which cornercase resolves itself. Rejected: `--at=22:00`.
- **`Model` and the issue's `Your words` give way to a note** with `Later` (`A scheduled agent runs with its default
  model.`, `A scheduled issue starts with its own prompt only.`): `queue add` takes no `--model` (upstream gaps), and
  `--prompt` with `--issue` is refused upstream.
- **Accounts** as for `start`: `--account` only where the choice differs from the default (`StartAccounts.picks`), the
  team's for a flow.

## Repeat

- **Only on Start's `Agent`**: cornercase refuses `--every` with `--issue`, `--workspace`, `--worktree`, `--at` and `--when`.
- **The chosen time repeats**: `In 2 h` becomes `Every 2 h` (`--every=2h`), `Tonight 22:00` `Every day 22:00`
  (`--every=day 22:00`) and `Pick a time…` a time of day (`--every=day <clock>`); the two `When …` chips rest.
- **The routine goes to the workspace's project** (`--project <id>`, no `--worktree`): each run starts in a new
  worktree from the default branch, so `Own worktree` and `Branch` give way to a note saying so, and the switch's own
  note says `Each run gets its own worktree`.
- **A daily repeat runs on the machine's clock**, which its hint says (`Every day at 22:00, on the machine's clock.`):
  `--every` takes no zone and a delay cannot repeat (upstream gaps).
- Rejected: weekday, weekly and every-N-days repeats (`weekday`, `monday`, `3d`), which need a picker of their own.

## The issue's form

- **`Agent`**: the five chips, no `Repeat`, the place, branch, agent and accounts of `start --issue`.
- **`Flow`**: only `When a machine is free`, the others resting, and the hint adds `A flow cannot be scheduled for a
  time.`: cornercase runs a one-off flow only with `--when free` (`--flow runs in a routine or once with --when free`), and
  a flow cannot repeat with an issue. The flow's project and branch, as `flow run`.

## The reset

- **`When Claude resets` shows whatever the agent**, as the issue lists it. Its hint is Claude's own login's
  `session (5h)` reset from the usage (`Claude's 5 h window resets in 2 h 10 min.`, or `Starts when Claude's 5 h window
  resets.` when it is not known), since cornercase's `claude reset` probes the own login, not the entry's account
  (upstream gaps). Rejected: a `When Codex resets` chip following the agent; `codex reset` is left out.

## After it is scheduled

- **The Scheduled screen replaces Start and what is under it** (`router.settle({ name: 'scheduled' })`), where the feed
  shows the new entry, as upstream's own form lands on its queue list. If Start is no longer on top, a `Scheduled` toast.
  Rejected: landing on the board with a toast, where the entry is not seen.
- **Nothing is remembered**: the last agent, workspace and flow stay those of the last start, since scheduling started
  nothing.

## Left out

- `--machine`, `--name`, `--mode`, `--fresh`, `--cleanup`, `first`, `codex reset`, weekday, weekly and every-N-days
  repeats, and editing, removing or reordering entries (Scheduled work).
