# Usage

The Claude Code and Codex plan limits of the connected machine, per account (#85): the side menu's footer, the
rail's ring (#94), the `Usage` screen and a line under Start's account. Code: `crates/core/src/cli/usage.rs` (and `usage/merge.rs`),
`src-tauri/src/commands/usage.rs`, `crates/core/src/demo/usage.rs`, `src/lib/usage.ts`, `src/lib/usage.svelte.ts`,
`src/routes/usage/`, `src/routes/menu/UsageFooter.svelte`, `src/routes/menu/UsageRing.svelte`, `src/routes/start/UsageNote.svelte`, `src/lib/ui/Meter.svelte`.

## What is read

- **`cornercase usage [--machine all] [--cached] --json`** (operation `usage`, 0.12.146; per account since 0.12.159;
  `--machine` and `identity` since 0.13.0, feature `machine-usage`). It prints `{"agents": [...]}`, and with
  `--machine all` also `"machines"` (left out when none is linked). Upstream: `src/control/usage.rs`,
  `src/cli/usage.rs`, `design/plan-usage.md`. `/cli` lets it through (`cli/reach.rs` refuses only `--remote`,
  `--remote-command`, no command and `start-server`).
- **Read from a row**: `agent`, `title`, `loading`, `read_at`, `plan`, `limits` (`label`, `percent`, `severity`, `resets_at`),
  `extra`, `notice`, `error`, and, present only with a value, `account` (absent for the agent's own login, which the
  app names `""`, as `AccountChoice`), `label` (else the account's name, else `""`), `active` (absent when false)
  and `identity`. **Not read**: `age`, `limited`, and a limit's `kind` and `scope`. Read leniently, as
  the other answers (`#[serde(default)]`, unknown keys ignored, a machine's `state` kept as text).
- **The ages come from `read_at` and the phone's clock**, as the board's `since` does (Board › Since when), not
  from `age`: `age` is right only when the answer is printed, and the screen keeps showing the answer for minutes. A
  clock off by minutes shows ages off by as much; `resets in …` counts to `resets_at` the same way, rounded up to the
  minute and never below `0m`, as upstream's `until`.
- **Exit 3 is a whole answer**: an agent (or a linked machine) that could not be asked, or was never read, still
  prints the full JSON with its `error`. The command reads it through `partial_json`, as `issue list`, so the others
  show and the failed card says `Usage unavailable: <error>`. A cached read before any read is always exit 3.
- **The fixtures** (`crates/core/tests/fixtures/control/usage/0.14.30/`) are 0.14.30's shapes, every key it
  prints, with made-up values: `accounts.json` (three accounts, as a fresh read), `unread.json` (the cached answer
  before any read: no limits, `read_at`, `age`, `plan` and `limited` null), `partial.json` (Codex's `error`).
  `every.json` is composed from upstream's `MachineUsage` (flattened `MachineRead` and `agents`): no machine was
  linked on the computer that made the others, so no real `--machine all` answer with machines was at hand.
  The identities are made-up hex.

## When it reads

- **Cached first, then fresh** (`UsageState`, `src/lib/usage.svelte.ts`): while nothing is shown for a scope,
  `usage --cached` shows the last numbers the machine kept at once, then `usage` asks the agents and replaces them. A
  failed cached read says nothing; a failed fresh read keeps what is shown and says why (the screen also offers
  `Try again` when nothing could be shown at all). Two scopes, the machine and `Every machine`, each with its own
  answer.
- **When**: the footer reads when the drawer opens, Start when it opens, the screen when it opens or its control
  changes, each only while connected. In two panes the sidebar's footer or the rail's ring is always in sight, so it
  reads when two panes appear and at each change of screen there (`glanced` in `App`), which `FRESH_FOR` keeps to one
  read a minute; reading once only would leave the ring hours old. **A fresh answer younger than `FRESH_FOR` (60 s) is not asked again**: a
  probe costs no tokens but runs `claude` and `codex` on the machine for a second or two each, and the drawer opens
  often. `Try again` ignores it. One load at a time per scope.
- **No polling, no timer**: upstream's dialog polls nothing either; the numbers move slowly. The screen's ages and
  countdowns tick every 30 s on the phone's clock.
- **Not through the ordered queue**: a fresh read waits for the probes (up to 10 s each, upstream) and must not hold
  a `send` behind it. The command runs on the transport, as the issues' reads.
- **One `UsageState` per shown machine**, made in `App.svelte`; switching machines makes a new one, so nothing of
  one machine shows on another.

## How it shows

- **Colours by each window's severity, as cornercase-terminal** (2026-12-13, #161, decided by the user; its
  `severity_color` in `src/ui/theme.rs`): `normal` in `--done` (green), `warning` in `--waiting` (orange),
  `critical` in `--failed` (red). `--accent` colours no usage bar or ring any more.
  - **The severity is the window's own `severity`** when it is one of the three names, else it comes from the
    percentage at upstream's thresholds (`Severity::of` in its `src/agents/usage/mod.rs`): `warning` from 75 %,
    `critical` from 90 %. A missing key, `null` or another word take the percentage. The core decides it
    (`Severity` in `cli/usage.rs`, read from a private `Window`), so the WebView gets a closed set (`normal`,
    `warning`, `critical`) and holds no threshold: a window whose severity disagrees with its percentage (50 %
    `critical`, 95 % `normal`) is coloured by its severity.
  - **This reverses the earlier rejection of `severity`**, which kept the three places on #85's "orange from 80 %".
    Now the rule itself is the terminal's, and reading each window's own severity is what makes the phone and the
    terminal agree on the same window.
  - **`critical` is taken by its name**, where upstream's `Severity::parse` names only `normal` and `warning` and
    leaves the rest to the percentage. cornercase prints `critical` only from 90 %, so both agree on every real
    answer, and the phone still follows if upstream ever trusts the agent's `critical`.
  - **Bars and the ring are always in the colour; text only from `warning`**: a value at `normal` keeps its line's
    colour (`--soft`, or muted in Start's line), as the mockups colour text only near the cap. Rejected: upstream's
    green percentage at `normal`, which would turn most of the Usage screen's text green.
  - **A line that shows one window** (the footer's line, the ring, Start's others) takes the window with the highest
    percentage, as before, and that window's severity.
  - The demo prints no `severity`, so its limits take the percentage's (work's week at 81 % is `warning`).
  - **One rule for 75 and 90**: upstream's `Severity::of`, in the core for a window without a `severity`, and in
    `contextUse.ts` (`severity`, #160) for context, which `status` gives as a percentage alone. The WebView has no
    other percentage-to-severity rule; usage keeps none in TypeScript, and `NEAR` / `near` (#85's 80 %) were removed
    when #160 and #161 met. The two languages cannot share the function; each is tested at both edges.
- **The footer** (`Drawer.png`): `Usage` and `All limits ›`, then one line per account with limits: the agent's id
  with a capital and its label (`Claude · work`), the limit closest to its cap (`81% week`, `22% 5 h`: `session
  (5h)` shortened to `5 h`) and a `Meter`. A green dot marks the account agents start with (`active`), read by
  VoiceOver as `, agents start with it` after the name. Accounts without limits (never read, failed, a notice) are
  left out: the screen explains them. Before any answer it says `Reading the limits…` while a read runs; after a
  read with nothing to show, the read's error or `No plan limits to show`. No footer without a machine. It takes the
  entries' side padding (`--inset`), so its text and bars start in the column of the entries' icons and the
  machine card's dot, as in the mockup.
- **The footer sits beside `Menu` in the drawer, not inside it**: other tasks of the epic change `Menu` and its
  entries at the same time. `Drawer`'s panel became a flex column so the footer rests at the bottom (`margin-top:
  auto`) and the panel still scrolls when its content is taller.
- **The ring** (#94, `WideRail.png`, `UsageRing`): at the foot of the rail, the highest usage of the machine's
  accounts (`highest` over the footer's lines: the largest `percent`, the first on a tie), a 28 px ring with a 3.5 px
  stroke, its track `--selected` as the `Meter`'s, its arc from 12 o'clock clockwise, in the severity's colour of
  the highest line's window, and its percentage, in that colour too, under it at 11 px / 700. A button to the Usage screen, the rail's only way there, named
  `Usage, <account> <percent>% <limit>`. Nothing before a read or with no account with limits.
- **The screen** (`Usage.png`, `src/routes/usage/`): `‹ Agents`, `Usage`, the `Segmented` control (`<machine>` /
  `Every machine`), a card per account (`AccountCard`: dot, `Claude Code · work`, the plan with a capital by CSS,
  `just now`; each limit with `34% · resets in 2h 14m` and a `Meter`; a limit with no `resets_at` shows its
  percentage alone), then the note on `●` and on what was asked, which names the agents of the rows and the
  machines that answered (a linked machine never read was not asked, so it is left out). The note rests at the
  bottom of the screen, as in the mockup (`margin-top: auto` in a screen at least as tall as the window, the agent
  screen's `min-height`), and follows the cards when they are taller. A card's title is an `h2` on the machine's
  own scope and an `h3` under `Every machine`, under its machine's `h2`, so VoiceOver's headings say which machine
  a card belongs to. States the mockup does not show: `Reading the limits…` the first time, the spinner in the bar
  while a fresh read runs over shown cards, `Not asked yet` for a row never read, `reading…` in place of the age
  while cornercase reads it, `Usage unavailable: <error>` over a card's older limits, a notice and `extra` as one
  muted line each, the reason over the cards when a fresh read failed, `No plan limits on this machine.`
- **A route without a machine** (`{ name: 'usage' }`): the screen and the footer show the active machine's usage.
  Nothing opens over it, so `navigation.ts` has no title for it. `All limits ›` closes the drawer and opens it with
  `side`.
- **`Every machine` is cornercase's `--machine all`**: the machines linked to the connected cornercase, not the
  phone's saved machines. It has no mockup; the layout follows upstream's Usage dialog (`app/usage_dialog/`): the
  connected machine's cards under its name, then a part per linked machine under its name. Its notes, from
  upstream's `machines.rs`: a machine never read shows no cards, only its `error` or `not seen yet`; one not
  `linked` says `seen 5 min ago` (or `not seen yet`) beside its name; a `linked` one with an `error` says
  `<error> · numbers read 5 min ago`, its cards kept. With no linked machine: `No other machine is linked to <name>.`
  The control always shows, since knowing whether a machine is linked takes the `--machine all` answer itself.
- **An account seen on two machines shows once** (upstream's `merge`, `joins` and `join` in
  `app/usage_dialog/limits.rs`), merged in the core (`usage/merge.rs`): walking the machines in order, a row joins a
  row already placed under another machine with the same `identity` that has not taken this machine yet. The placed
  row keeps its `account`, `label` and `active` and takes the other fields of the more recent reading (`read_at`
  compared as text, upstream's fixed-width UTC; none is older than any); it says `on Studio, vps` under its title.
  Percentages are never added. Codex rows carry no `identity`, so they never merge; two rows of one machine never
  merge. **`identity` never reaches the WebView**: it is not a field of `AccountUsage`. Rejected: merging in
  TypeScript, which would need the identity in the bindings; adding the percentages of two machines, which would
  count one plan twice.
- **Start's line** (`StartLater.png`, `UsageNote` under the account picker of the agent's and the issue's form):
  `personal: 8% of 5 h, 19% of the week · work is at 81% of its week`, the chosen account's limits, then each other
  account of the same agent whose closest limit is at `warning` or more, the percentages at `warning` in orange and
  at `critical` in red, the others muted as the sentence. It also shows for an agent without added
  accounts (Codex), where the picker hides, named by its title. Nothing shows while nothing is known. Worded by what
  is used, as the mockup, not by what is left. It keeps a field's rhythm (Look › Forms): when the line under the
  last picker is empty (the account picker's error line, or the agent picker's while it has no error, and no
  signed-out note under the account), the note takes its place, about 6 px under the box
  (`StartForm.pickersLeaveRoom`, `margin-top: calc(-16px - var(--gap))`), and it always leaves 22 px under itself
  before the next label. Its others are keyed by their place, since two accounts may share a label. It reads the machine's scope, so the footer's read serves it too.
- **`Meter`** (`src/lib/ui/Meter.svelte`): a 4 px track in `--selected`, its fill a `tone` (`accent`, the default,
  `done`, `waiting` or `failed`): usage passes its severity's, the context sheet `accent` below 75 % and its severity's from
  there (`meterTone`, [Context use](context-use.md)); capped
  at 100 %, hidden from VoiceOver since the text beside it says the number.

## Left out

- Flows' per-agent account pickers, the board, machine rows and the connection bar get no usage.
- `extra` is shown as cornercase writes it, not parsed as money.
- `usage --machine NAME`, `stats`, context use, `account use` or any change of account from the phone.
- Notifications near a cap, a background refresh.

## Not checked live

This task ran no simulator or emulator (the machine was shared): the footer at the bottom of the drawer with a short
and a tall menu and the safe area under it, the screen in one pane and two, `Every machine` against a cornercase with
a linked machine, VoiceOver on the cards and the footer, the demo's three places. The severity's three colours
(#161) were not seen on a device either: they were checked in the rendered markup of the tests. Whether a signed-out Claude account
answers with an `error` or a `notice` was not seen live (both accounts at hand were signed in); both show.
