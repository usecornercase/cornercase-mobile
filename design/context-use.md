# Context use

How full the agent's context is, as a chip in the chat's header, and on a tap what fills it (#104, epic #110, design
of 2026-11-26, mockup `Chat.png` in the `mockups` branch, `navigation/`). Code: `crates/core/src/cli/context.rs`
(the types and the argv), the `context` and `compacted` of `cli/status.rs`'s `Pane` and of `board.rs`'s `AgentRow`,
`src-tauri/src/commands/context.rs`, `crates/core/src/demo/context.rs`, `src/lib/contextUse.ts` (the words),
`src/lib/contextUse.svelte.ts` (the state), `src/routes/agent/ContextChip.svelte`, `ContextSheet.svelte` and
`HeaderChip.svelte`.

## Where the number comes from

- **The chip reads `status`, not `context --cached`.** Every pane of `status --json` and `status --follow` carries
  `context` (a percentage or `null`) and `compacted`, the same number `context` prints (both are upstream's
  `term.context.context().percent`), and a change of the percentage sends a new `status` line. So the row carries
  them (`AgentRow.context`, `AgentRow.compacted`), the chip follows them while the chat is open, and it costs no
  command, as #103's chip takes `pull_request` from `status`. Rejected: the issue's `context --pane P --cached
  --json` when the chat opens and again on each `pane-status-changed`: the same number, a command per opening, and
  stale between two status changes.
- **The row is sent again when a percentage moves**: `agents-changed` carries the rows whole, so a pane whose
  context goes from 61 to 62 % sends them, as a new `since` does. Accepted: the percentage moves at most once per
  turn of the agent.
- **`compacted` is read as `false` when absent**: upstream leaves it out while false.

## What the sheet reads

- **`cornercase context --pane P --boot B [--cached] --json`** (operation `context`, 0.12.243, upstream #607;
  `--boot` since 0.13.30, #732, both below the app's floor). In every contract fixture of the repo, so it turns away
  no server the app accepts and needs no `SINCE` entry; no feature string. Upstream: `src/app/control/context.rs`,
  `src/agents/breakdown.rs`, `design/context-use/breakdown.md`.
- **Read**: `title`, `model`, `percent`, `compacted`, `age`, `notice`, `error`, and in `breakdown`
  `conversation`, `total_tokens`, `max_tokens`, `percent`, `categories` (`name`, `tokens`, `kind`), `memory_files`
  (`path`, `tokens`) and `mcp_servers` (`name`, `tools`, `loaded`, `tokens`). **Not read**: `pane`, `agent`,
  `loading`, `read_at`, and in the breakdown `model`, `auto_compact_at`, `mcp_instructions`, `skills`, `messages`
  and a category's `id`. Leniently, as the other answers (`#[serde(default)]`, unknown keys ignored).
- **`kind` stays text**, as upstream keeps it (`used`, `deferred`, `buffer`, `free`, or anything a new Claude
  adds): the sheet places a category by its kind, and a kind it does not know is no row.
- **The age from `age`, not `read_at`**: the read is dated `now - age` on the phone's clock when the answer comes,
  so no clock of the machine is needed. `age` and `read_at` date the last *breakdown*; the percentage is always
  current.
- **Exit 3 is a whole answer**: a read that failed prints the full JSON with `error` beside the last good numbers,
  read through `partial_json` (`reach::partial`), so the sheet keeps them and says why. Exit 1 gives cornercase's
  reason without `Error:` (an unknown pane, a pane that runs no agent), exit 4 is `stale_boot`.
- **One-shot on the transport, not the ordered queue**: it writes nothing, and a fresh read waits for a second
  `claude` (3 to 10 s, 25 s at most upstream), which must not hold a `send` behind it.
- **The fixtures** (`crates/core/tests/fixtures/control/context/0.14.30/`), written by hand in a live answer's key
  order: `cached.json` is a live `--cached` answer of 0.14.30 as printed (a pane never read: no breakdown, no age);
  `breakdown.json` uses upstream's own sample (`tests/fixtures/claude/2.1.316/context-usage.jsonl`: 251,853 of
  1,000,000 tokens, its eleven categories, two memory files, one MCP server) with every key the app does not read;
  `failed.json` is it with `error`; `other-agent.json` is Codex's `notice` without a breakdown. A fresh answer's
  JSON was not taken live (below), so `breakdown.json` is composed from upstream's types.

## When it reads

- **Only on a tap**: the chip's tap and the sheet's `Ask again`. Never on opening the chat, on a timer or on an
  event: a fresh read of Claude Code starts a second `claude` and the person's MCP servers again. Another agent
  answers at once with its `notice`.
- **Cached first, then fresh** (`ContextState`), as Usage: while nothing is shown, `--cached` gives the last
  breakdown the machine kept and its age at once, then the fresh read replaces it. A failed cached read says
  nothing; a failed fresh read keeps what is shown and says why. One read at a time; a tap during one shares it.
- **No `FRESH_FOR` and no toast**: the conversation may have moved since the last read, and the tap is the person
  asking; the sheet is in front and shows the reason itself.
- **One `ContextState` per chat**, derived from `chat` in `App.svelte`: another pane or machine gets a new one, so
  nothing of one agent shows on another. The sheet is drawn by `Agent.svelte` only while `filling` is the chat's own
  `ContextState`, so it closes when another agent takes the screen and never comes back by itself. Rejected: keying
  it by the pane's number, which `Agent` keeps across chats (it is not keyed in `App.svelte`): the same pane id on
  another machine showed the sheet over another agent, empty, and coming back to the pane opened it again.
  Closing it does not stop a read on its way.
- **Screen readers hear the read**: the footnote is a polite live region, always in the sheet (empty when nothing is
  read or asked), so `Asking the agent…` and then `Read just now` are spoken; the error is an `alert`.

## How it shows

- **The chip** (`Chat.png`): in the header's row of chips, after the pull request's chip, `--gap` apart, the same
  pill (`HeaderChip`, which both chips share: 30 px inside a 44 px button, 1 px `--border`, `--radius-control`,
  `--panel`, 14 px, `--hover` when pressed or pointed): Lucide's `gauge` (the mockup's open arc and needle) in `--muted`, `Context` in `--soft`
  and `62%` in `--text` with tabular figures. The row wraps on a narrow phone and goes out of sight with the large
  header while the keyboard is open; no chip in the compact bar. VoiceOver reads `Context 62% used`.
- **States the mockup does not show**: the number orange (`--waiting`) from 80 %, the rule Usage already has; a pane
  just compacted (no percentage, `compacted`) shows `Context compacted`; a pane with neither shows no chip, and no
  row when there is no pull request either.
- **The sheet has no mockup**: it follows upstream's Context dialog and the app's sheets (`CloseConfirm`'s title and
  actions). `Context`; `Claude Code · Opus 5.5`; `251.9k of 1M tokens · 25%` (or `14% of its window used`, or
  `Compacted`); a `Meter`; then, scrolling inside the sheet (`max-height: 50vh`), a row per category of kind `used`,
  `buffer` or `free` in the answer's order (the last two muted) with its tokens and share of the window, `Not
  loaded: MCP tools 199.9k · System tools 19k` for the `deferred` ones, `Memory files` and `MCP servers` with
  theirs (their tokens in the tokens' column, the shares in a column of their own `6ch` wide, so the figures line up), and `No conversation yet: this is what a new one starts with.` when there is none; the notice; the error
  (`Context unavailable: …`); the footnote (`Asking the agent…`, `Read 12 min ago · asking again…`, `Read 20 s ago`),
  and `Ask again` (resting while asking) and `Done`. A popover anchored to the chip in a wide window.
- **A `Meter`, not upstream's coloured bar**: the theme has no palette for nine slices, and the rows say the same.
- **Numbers as upstream writes them** (`tokens` and `share` in `src/agents/breakdown.rs`): `251.9k`, `6k`, `1M`,
  `20.6%`.
- **A memory file's path is cut on screen** to its last two segments (`…/web-shop/AGENTS.md`); the whole path still
  reaches the WebView. Recap sends no path, for its own reason; if paths should stay on the machine here too, cut them
  in the core.
- **Category names are the agent's own** (`Messages`, not the issue's "conversation"): no mapping to keep.

## The demo

`context --json` (`demo/context.rs`, `data/context.json`): every agent pane of `projects.json` has a percentage (62
on the mockup's `Add Apple Pay to the checkout`, 81 on one so the orange shows); `--cached` answers it with no
breakdown and no age, since the demo remembers no read; a fresh read answers `age` 0 and a breakdown built from the
fixed part in `context.json` (fictional, under `/Users/demo/src/acme-store/`), `Messages` as what is left of the
pane's percentage of the window, and the buffer and free space up to it. An agent the demo starts has no percentage,
so no chip.

## Left out

`skills`, `messages` (the tools behind the conversation), MCP server instructions, the autocompact threshold, a
coloured bar per category, opening a memory file, a chip or a number on the board's rows or in the compact bar, any
automatic fresh read, and a workaround for agents other than Claude Code (they show cornercase's notice).

## Not checked live

No simulator or phone in this task (the machine was shared by several runs): the chip's row on a 375 pt phone, the
sheet on a phone and as a popover, VoiceOver, and a fresh answer's JSON (a fresh read on the shared machine would
start every MCP server of the session again). `context --cached --json` of 0.14.30 was checked live on 2026-12-13
and matches `cached.json`'s keys.
