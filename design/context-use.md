# Context use

How full the agent's context is, as a chip in the chat's header, and on a tap what fills it (#104, epic #110, design
of 2026-11-26, mockup `Chat.png` in the `mockups` branch, `navigation/`). Code: `crates/core/src/cli/context.rs`
(the types and the argv), the `context` and `compacted` of `cli/status.rs`'s `Pane` and of `board.rs`'s `AgentRow`,
`src-tauri/src/commands/context.rs`, `crates/core/src/demo/context.rs`, `src/lib/contextUse.ts` (the words),
`src/lib/contextUse.svelte.ts` (the state), `src/routes/agent/ContextChip.svelte`, `ContextLine.svelte` (#160),
`ContextSheet.svelte` and `HeaderChip.svelte`.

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
- **States the mockup does not show**: the number in `--waiting` from 75 % and in `--failed` from 90 % (#160),
  cornercase-terminal's `Severity::of` (`WARNING_FROM = 75`, `CRITICAL_FROM = 90`, `src/agents/usage/mod.rs`) and
  `percent_span` (`src/ui/workspaces.rs`: dim when normal, the severity's colour otherwise), upstream `main` at
  `735b716`, decided by the user on 2026-12-13; it replaces #104's orange from 80 %. The two numbers live in
  `contextUse.ts` (`severity`), the WebView's only percentage-to-severity rule: usage (#161) reads each window's
  `severity` from the answer, which `status` does not give for context, and the core works out a missing one with
  the same 75 and 90 (`Severity::of` in `cli/usage.rs`, [Usage](usage.md) › How it shows). Both take the bindings'
  `Severity` type. The sheet's `Meter` takes context's severity too (`meterTone`, merged with #161): `--accent` below
  75 %, as before, then `--waiting` and `--failed`, so the bar, the chip and the line agree. #104's `NEAR` (80 %)
  and `near` were removed from `usage.ts` with it. A pane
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
- **The line by the composer (#160)**: the chip scrolls away with the large header, so in a long chat a context
  near its end would be out of sight just when it matters. From 75 % (the warning itself: the line is there exactly
  while the chip is tinted) the composer shows one line: a 16 px ring filled to the percentage and `Context 84%`, in
  `--waiting`, `--failed` from 90 % (the arc full from 100). Below 75 % and without a percentage (`compacted` alone
  included) there is none. It reads the row's `context` like the chip and costs no command; its tap is the chip's
  tap, through the same `measure` of `Agent.svelte`, anchored to the line in a wide window (When it reads › Only on a
  tap still holds). The words say the share used, `Context 84%`, not `16% left`: the chip on the same screen and the
  sheet it opens both say the share used, `status` gives that number, and Claude Code counts `left until
  auto-compact`, to a threshold the app does not read, so `100 − percent` would disagree with it. VoiceOver reads
  `Context 84% used, near its end`, a button: the colour alone says why the line is there, and the header's chip,
  still in the page, already says `Context 84% used`. No live region (Chat › The thread keeps one): the line is
  found, not announced.
  - **The band**: the line takes the 24 px between the thread and the capsule (the screen's 16 px gap plus the
    composer's 8 px top padding). The composer reaches 16 px up with a negative top margin and drops its top padding,
    and the band's negative bottom margin cancels the composer's own gap after it, so the composer's outer box, the
    thread's height and the capsule's place are the same with and without the line (`ComposerShell`'s optional
    `brim`, which a bot's composer leaves out). It must move neither the thread, which follows its box's height while
    the keyboard is open, nor the field. Its content starts 12 px from the capsule's left edge, where the attach icon
    starts.
    - **Empty only with the keyboard closed**: there the thread's end sits 16 px above the composer, so the band covers
      nothing at the end. With the keyboard open the boxed thread's end reaches the composer's top (its `.room`, Chat ›
      The keyboard follows the finger down), so only the 8 px are empty: while the line shows, `Agent.svelte` passes
      `brimmed` to `Thread`, whose `.room` grows from `100vh` less the gap to the whole `100vh`, and the thread goes to
      its end when the line comes or goes if it was there (its `$effect` follows `brimmed` as it follows `tall`; the
      room is not the box, so `tall` does not change). Rejected: dropping the negative margin in that layout, which
      grows the composer 16 px up and shrinks the thread's box, so the messages move as the line comes and goes.
      Mid-scroll, in both layouts, the band's glass covers 16 px more of the thread than before: accepted, since it is
      what the line costs.
    - **The cap grows with it**: the composer's height is capped (`--over-composer`) on its border box, which the band
      makes 16 px taller for the same content, so `.brimmed` lowers `--over-composer` by 16 px. Without it, a composer
      at its cap (a long draft with the keys or a question, easy with the keyboard open) would lose 16 px of its view
      and give them to the thread as the line comes.
    - **Its focus ring is inside the band** (`outline-offset: -2px`, as the board row's actions): the composer scrolls
      (`overflow-y: auto`) and has no top padding while brimmed, so a ring outside the button would be cut at the
      top.
  - **The target is 24 px tall**, under the app's 44 px, because that band is all there is; it meets WCAG 2.2's
    minimum (2.5.8, 24 × 24), and the chip opens the same sheet at 44 px. Only the content's width plus 12 px on each
    side is tappable, not the whole band: a tap starts a fresh read and a second `claude` on the machine, so a miss
    aimed at the field must not open it. The button keeps the field's focus (`mousedown` prevented, as `Send`), so
    closing the sheet gives it back and the keyboard returns.
  - **References**: Orca's `MobileNativeChatContextUsage.tsx` (a 16 px ring, stroke 2, its track at 25 % of the
    tint) and T3 Code: quiet until it matters.
  - **Rejected**: a row in the composer's `above` (with the keyboard open the thread, at its end, jumps up by the
    row's height; with it closed the composer covers the live line); a line under the capsule (16 px of room with the
    keyboard open or without a home indicator); a ring inside the capsule (it narrows the field, so typed text wraps
    again); `N% left`; a `Compact` action (`/compact` is Claude Code's only); a second sticky row (about 36 px, scarce
    with the keyboard open); an `i` button in the bar (44 px of the compact line's title); the full chips in the
    sticky bar on iPad.
- **A `Meter`, not upstream's coloured bar**: the theme has no palette for nine slices, and the rows say the same.
- **Numbers as upstream writes them** (`tokens` and `share` in `src/agents/breakdown.rs`): `251.9k`, `6k`, `1M`,
  `20.6%`.
- **A memory file's path is cut on screen** to its last two segments (`…/web-shop/AGENTS.md`); the whole path still
  reaches the WebView. Recap sends no path, for its own reason; if paths should stay on the machine here too, cut them
  in the core.
- **Category names are the agent's own** (`Messages`, not the issue's "conversation"): no mapping to keep.

## The demo

`context --json` (`demo/context.rs`, `data/context.json`): every agent pane of `projects.json` has a percentage (62
on the mockup's `Add Apple Pay to the checkout`, 81 on one so the orange shows, the chip's number and the line by the composer in `--waiting`; no pane shows the
red); `--cached` answers it with no
breakdown and no age, since the demo remembers no read; a fresh read answers `age` 0 and a breakdown built from the
fixed part in `context.json` (fictional, under `/Users/demo/src/acme-store/`), `Messages` as what is left of the
pane's percentage of the window, and the buffer and free space up to it. An agent the demo starts has no percentage,
so no chip.

## Left out

`skills`, `messages` (the tools behind the conversation), MCP server instructions, the autocompact threshold, a
coloured bar per category, opening a memory file, a `Compact` action, a chip or a number on the board's rows or in the compact bar, any
automatic fresh read, and a workaround for agents other than Claude Code (they show cornercase's notice).

## Not checked live

No simulator or phone in this task (the machine was shared by several runs): the chip's row on a 375 pt phone, the
sheet on a phone and as a popover, VoiceOver, the line by the composer (the band on a phone, with the keyboard
open, the 4 px between it and the capsule, VoiceOver, the popover over it), the chip's red, and a fresh answer's JSON (a fresh read on the shared machine would
start every MCP server of the session again). `context --cached --json` of 0.14.30 was checked live on 2026-12-13
and matches `cached.json`'s keys.
