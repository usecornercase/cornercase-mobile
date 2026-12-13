# Recap

What the agents of the connected machine did, now, yesterday and this week, as cornercase's recap agent wrote it
(#105): the menu's `Recap` entry and its screen. Code: `crates/core/src/cli/recap.rs`,
`src-tauri/src/commands/recap.rs`, `crates/core/src/demo/recap.rs` (and `demo/data/recap.json`),
`src/lib/recap.ts`, `src/lib/recap.svelte.ts`, `src/routes/recap/`.

## What is read

- **`cornercase recap now|yesterday|week [--fresh] --json`** (operation and feature `recap`, both in every contract
  the app accepts). Upstream: `design/recap.md`, `src/cli/recap.rs`, `src/control/recap.rs`, `src/recap/`, at
  `735b7169` (0.14.31). `/cli` lets it through (`cli/reach.rs` refuses only `--remote`, `--remote-command`, no
  command and `start-server`).
- **Read**: `label`, `written_at`, `agent`, `text`, `places`, `empty`, `error`, `outdated`; of a place `kind`, the
  `label` of `project` and `workspace`, `tab`, `agent`, `conversation`, `pane`, `boot`, `number`, `url`. **Not
  read**: `range`, `day`, `from`, `to`, `zone`, `age`, `title`, `account`, `model`, `effort`, `language`, `tokens`,
  `conversations`, `dossier`, `loading`, `progress`, `changed`, and a place's `branch`, `state`, `status`,
  `checks`. Read leniently, as the other answers.
- **A place's name is made in the core** (`RecapPlace.label`), by upstream's rule (`recap::text::label`): `#41` for
  a pull request with a number, else the labels of project, workspace and tab joined by ` › `, else the id. **No
  path reaches the WebView**: `RecapPlace` has no field for one, as `identity` in Usage. The type is `RecapPlace`, not
  `Place`, since specta exports one namespace and Start has a `Place`.
- **Exit 3 is a whole answer**: a run that failed prints the full JSON with its `error`, and the last good `text`
  when there is one. The command reads it through `partial_json` (`reach::partial`), so the screen shows the text and
  says the run failed. Exit 1 without JSON (another run with other options, a server without `recap`) is the
  command's error.
- **The fixtures** (`crates/core/tests/fixtures/control/recap/0.14.31/`) are composed by hand from upstream's
  `RecapInfo` and `Place`, every key it prints, with made-up values: a real answer would run an agent over the
  developer's own conversations. `now.json` (three sections, a code span, `Closed halfway:`, four conversations and
  two pull requests), `empty.json` (nothing to sum up), `failed.json` (the last text with `Not logged in` and
  `outdated`), `unwritten.json` (a run that failed with nothing ever written).

## When it reads

- **No cached-first read**: `recap` has no `--cached`, as `usage` has. A current result is answered at once; a due
  one makes the request wait for the agent (usually under a minute, up to 10 upstream), so the first screen of a range
  says `Getting the recap…` and that `<machine>` may take a minute. The transport's 45 s silence timeout does not cut
  the wait: cornercase pings `/cli` every 15 s.
- **When**: on opening the screen, on a range change and when the connection comes back, each only while
  connected (`RecapState.load`). **An answer younger than `FRESH_FOR` (60 s) is not asked again**, per range, so
  going to an agent and back asks nothing; cornercase's own cache decides whether an older one is written again.
  `Write again` (`--fresh`) and `Try again` ignore it. One read at a time per range; a recap that carries its own
  `error` counts as answered.
- **No timer, no polling, no `events`**: the `recap` event is still ignored (Left out). The foot's age ticks every
  30 s on the phone's clock, as Usage's.
- **Not through the ordered queue**: a run may wait minutes and must not hold a `send` behind it. The command runs on
  the transport, as Usage's.
- **One `RecapState` per shown machine**, made in `App.svelte`. Its `range` lives in the state, not in the screen,
  so coming back from an agent shows the range that was open.

## How it shows

- **The screen** (`Recap.png`): the connection bar, `Recap` and `Write again` (Lucide's `rotate-cw`, the link
  button's look, its spinner in place of the icon while a read runs over a shown text, resting while not connected),
  the `Segmented` control `Now · Yesterday · Week`, the text, and the foot resting at the bottom of the screen (the
  Usage screen's `min-height` and `margin-top: auto`), its rule across the whole width.
- **The text as blocks, not `Markdown.svelte`** (`blocks` in `src/lib/recap.ts`): `parse` from `markdown.ts`, then
  a heading is a section heading and each bullet, paragraph or other block one line, without bullet markers as in the
  mockup; `Closed halfway: …` is one more line. In a line, `[c3]` and `[p1]` become place pieces when `places` has
  them and stay as written otherwise, as upstream. Rejected: a place node in `Markdown.svelte`, which would change
  the chat's renderer for a screen with three kinds of block.
- **The dots follow the English headings** the upstream prompt asks for: `Needs you` and `On you` orange
  (`--waiting`), `In progress` yellow (`--working`), `Done today` and `Done` green (`--done`). A heading in another
  language (`recap_language`) or a week's project shows without a dot. Rejected: guessing the section from its
  position (an empty section is left out) or from the places' statuses.
- **Following a place happens in the WebView**, from the board's rows: a conversation place opens the first row of
  the same `agent` and `conversation` (`AgentRow.conversation`, the pane's `conversation` of `status`), else the row
  of its `pane` while its `boot` is the row's, upstream's rule for external clients. So a name is a link only while
  its agent is on the board, and plain text the moment it leaves. Rejected: a command that resolves a place at the
  tap, which could not say beforehand whether a name opens anything.
- **A pull request has three endings**: the `PR` tab of the workspace whose row on the board has a pull request with
  that URL; else the URL in the browser (`opensOut`, as the chat's links); else plain text. A workspace with no agent
  has no row, so its pull request goes to the browser.
- **The foot**: `Written by claude 4 min ago from your agents' conversations.`, from `agent` (the id, as the mockup)
  and `written_at` with the phone's clock; `Tap a name to open its agent.` only when a name of the text opens
  something; ` Some of it has changed since.` when `outdated`.
- **States the mockup does not show**: `Getting the recap…` and the minute's note the first time; the label over the
  text of `yesterday` only (`yesterday · fri 31 oct`, since on a Monday it is Friday); cornercase's sentence when
  there is nothing to sum up; `Could not write it again: <error>` over the last good text; a command that failed, as
  Usage's (the reason with `Try again`, or over the text it keeps); nothing under the control while not connected,
  since the bar says why, not even the reason of a read that failed before.
- **A read that runs always shows** (UI review of #105): with nothing shown, `Getting the recap…` takes the place
  of an earlier reason, so `Try again` and a returning connection say at once that they read; `Write again` rests
  during that first read, since a tap would do nothing, and spins over a shown text. The `Try again` of `No recap
  yet` spins while it reads and rests while not connected, as `Write again`.
- **"None set up" is a failed run with nothing written**: cornercase has no "no recap agent" state (`recap_agent`
  defaults to `auto`), so what the phone can see is an `error` with no `text`. The screen says `No recap yet:
  <error>`, that an agent on the machine writes it, chosen in cornercase › Settings › Agents › Recap, and offers
  `Try again`.
- **A route settled over the board** (`{ name: 'recap' }`), with the menu's bar, no back button: Look › Navigation.

## Left out

- The other entries of the menu, their badges and counts.
- Recap's settings from the phone (agent, account, model, effort, language, instructions), and `--agent`,
  `--account`, `--model`, `--effort`, `--language`, `--dossier`.
- The `recap` event: no progress while a run writes, no notification, no refresh when a recap is written elsewhere.
- Striking the places in `changed`; tokens, model and the count of conversations.
- Other machines' recaps (upstream has none), a background refresh, sharing or copying the text.

## Not checked live

This task ran no simulator or emulator (the machine was shared): the screen against `Recap.png` on a phone and in two
panes, a place that wraps (WebKit lays a button out as one box, so a long name moves whole to the next line), a first
`Now` that waits for the agent, a signed-out recap agent, the demo's places. The sizes read from the mockup by eye
(15 px text, 22 px lines, 6 px dots, 24 px between sections) were not measured on a device.
