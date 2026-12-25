# Bots

The connected machine's bots (#92, epic #110): the menu's `Bots` entry, the list of the machine's bots and each
bot's chat, which is the agents' chat. Code: `crates/core/src/cli/bots.rs`, `Store::bots`, `What::Bot` in
`crates/core/src/cli/events.rs`, `src-tauri/src/commands/bots.rs`, `bots-changed` and `bot-heard` in
`src-tauri/src/events.rs`, `crates/core/src/demo/bots.rs` (and `demo/data/bots.json`), `src/lib/bots.ts`,
`src/lib/bots.svelte.ts`, `src/lib/botChat.svelte.ts`, `src/lib/face.ts`, `src/lib/ui/Face.svelte`, `src/routes/bots/`,
and the chat's shared pieces `src/routes/agent/ChatPane.svelte`, `ComposerShell.svelte` and `Thread.svelte`.

## What is read

- **The list: the app feed's `bots`**, upstream's `BotInfo` (`id`, `name`, `state`, `unread`, `last` with `kind`,
  `text` cut to 200 characters and `at`), on every line of `status --app --follow --json`, which the `Store` already
  follows. As for TODO, the list is live with no new stream and the menu's count comes for free. `state`, `unread` and
  `last` are read with defaults, so a bot with only `id` and `name` still lists; `kind` and `state` stay strings, so a
  kind a later cornercase adds is drawn rather than refused. An element that does not parse is skipped. **Rejected:
  polling `bot list --json`**, which would need a timer to see an answer arrive.
- **`Store::bots`** reads the last app line: `None` before it comes, the list otherwise (no `bots` key is an empty
  list: upstream leaves the key out when there are none).
- **A bot's chat: one `bot history BOT --json --last 200`** when the chat opens, then **`--after <last id>`** to catch
  up: on the return to the foreground, on `pane-status-changed` for the whole machine (a reconnect) and when an event's
  id jumps past the next one. Lines are merged by id (`merged`), so a line read twice is held once.
- **Events: `{"event":"bot","bot","line"|"state"|"change"}`** from `events --json --notices`. `What::Bot` keeps `line`
  and `state`; `change` (created, edited, removed) is not read, since the app feed carries the list. The shell sends
  `bot-heard { machine, bot, line, state }` for a line or a state and nothing for an event with neither.
- **Contract**: the operation `bot` and the feature `bots` are required, both since 0.13.77 (`SINCE`), older than
  `cli-endpoint`, so they turn away no server the app accepts (Connection › The contract).

## What is sent

- **`bot say BOT --json -`** with the text on stdin, through the ordered queue (`asked`), whose result carries the
  command's answer `{"bot","line"}`: the line is merged at once, so your bubble turns into the thread's line without
  waiting for the event. Stdin rather than an argument, so a text that starts with `-` is not an option.
- **`bot stop BOT`** from `Stop` while the bot thinks; a failure is an error toast.
- **`bot seen BOT`** while the chat is shown and the list says `unread` is above zero: once per value of the count, so
  a list that still shows the old count while the mark travels sends nothing more, never two at a time, and again for
  a count that changed meanwhile; a failure lets the next look try again. A count back at zero re-arms it, so the
  next answer at the same count (1 again after a send) is marked too (code review of #92).
- **`bot` through the queue** for `say`, `stop` and `seen` (`reach::ask`), as `todo` and `mark`: quick writes whose
  order matters. `bot history` is a one-shot read on the transport, as `read --messages`.

## The list

- **The menu**: `Bots` second, after `Agents` (`Drawer.png`'s order), with Lucide's `bot`. On its right, muted, `N new`
  with N the number of bots with something unread (`unreadBots`), and `N bots with new messages` for readers; nothing
  at zero. In two panes' rail (#94) the count is only said, as TODO's is. The count is of bots rather than answers: it
  matches the one dotted row of the mockup. The tip names
  `bots` (`FirstBoard.png`).
- **The screen** (`Bots.png`): settled over the board as Recap, Scheduled and TODO; the title, then one row per bot in
  the feed's order (gpui's page does not sort either), then the foot.
- **A row**, a button across the width with a rule under it, 12 px above and below the 44 px face (68 px, as
  `Bots.png`): the face, the name in 600, the time of `last.at` on the right in 13 px muted (`listTime`: `now` and `N
  min` under an hour, `09:00` today, `Yesterday`, the weekday within the week, else `Nov 20`; none without `last`), and
  the preview under it.
- **The preview** follows gpui's `preview.rs`: the first line of `last.text` without its Markdown lead (`#`, `>`, a
  list mark, a task box) and marks (`**`, `__`, `~~`, backticks), `You: ` before your own, cut at 120 characters with
  `…`. Muted, or in the text colour with an 8 px `--brand` dot when the bot has unread answers, the dot in its own
  column at the row's end, centred on both lines, so the time moves left beside it as in `Bots.png`. **`Thinking…`
  while the bot thinks and has nothing unread**: the design comment of 2026-11-26 says the row reads `Thinking…`, and
  `Bots.png` (same date) draws a working bot with its last answer and the dot; with something unread the answer is the
  news, so it stays. `No messages yet` for a bot that never said anything. The row's accessible name is `<name>,
  <preview>`, with `, new messages` when unread, and `, working` after the name when the bot thinks but its preview
  shows the unread answer: the face's mark is hidden from readers.
- **States**: `Getting the bots…` with the spinner before the first app line; `Not connected to the machine. Its bots
  show once it connects.` while there is no list and no connection; `No bots on this machine yet. Make one there with
  cornercase bot new.` for an empty list. The foot always: `Bots live outside the projects, each with its own chat and
  memory. Opening one shows the same chat as the agents'.`

## The face

- **gpui's `src/ui/face.rs`**, drawn in CSS: a blob with the radii 0.5, 0.46, 0.5 and 0.42 of its size, filled with
  `linear-gradient(160deg, lit, body)`, `lit` being the body 18 % towards white; two eyes 0.12 × 0.22 of the size,
  fully rounded, at 0.34 from the top and 0.30 and 0.58 from the left, in `rgb(18 18 23 / 0.86)`.
- **The colour from the id**: djb2 with xor over the id's UTF-8 bytes from 5381, `% 12` into
  `[1, 2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 14]` of the terminal's palette (`tokyoNight`); a bright index whose colour is
  its plain one's is lifted 32 % towards white. The vectors in `face.test.ts` (`prs` 5, `reviewer` 5, `standup` 11,
  `librarian` 2, `on-call` 14, `oncall` 13, `news` 3, `releases` 4, `año` 6, `""` 6) were computed against gpui's Rust.
- **The working mark** while the bot thinks: `StatusDot`'s `working` on a `--glass` disc at the bottom right, 16 px on
  the 44 px face, scaled with it.
- **Rejected**: initials in a circle (upstream draws faces); a colour picked and kept on the phone. The window's own
  colour, picked in its form, lives in gpui's file and is not in `BotInfo`, so the phone draws the id's colour and can
  differ from the window (Upstream gaps).

## A bot's chat

- **The agents' chat, shared rather than drawn again** (`Bots.png`'s foot: "the same chat as the agents'"):
  - `Thread.svelte` takes any `Threaded` chat (the `Chat` of an agent and the `BotChat` of a bot) and a `tail` snippet
    where `AgentLine` was: the agent passes its live line, the bot its own. Its bubbles, landing, keyboard box and
    `readingNote` are the agents'.
  - `ChatPane.svelte` is what `Agent.svelte` had around its content: the section, the keyboard and the keys' top, the
    floor; its `children` snippet gets `seen` and `drop`.
  - `ComposerShell.svelte` is what `Composer.svelte` had around its parts: the sticky foot, the capsule and `Send`. The
    agent's composer adds the news, the question, the keys, the thumbnails and its two icon buttons; the bot's adds
    only its field, `Message <name>`, and sends on `Send` and Cmd/Ctrl+Return. A field with nothing before it gets a
    12 px (`--inset`) left inset, so its text keeps off the capsule's rounded edge, as `Wide.png`'s `Answer claude`.
  - `Sent.svelte` takes a `Resendable` (`retry`, `edit`, `canRetry`), so a failed send offers `Retry` and `Edit` in a
    bot's chat as in an agent's.
  - **Rejected: a chat screen of its own** with its own copy of the scroll and keyboard rules, which copies code the
    rules forbid copying and doubles what must be checked on a device.
- **The connection bar** on a phone, above the `NavBar`, as on an agent's chat (`Chat.png`): `barred` covers the
  `bot` route.
- **The header**: `NavBar` with `‹ Bots`, then the face at 32 px (with its mark) and the name as the title. Until the
  list is here the title is the id.
- **What is drawn**: `you` lines as your bubble; `bot` lines as Markdown under their time; `error` lines as their text
  in `--failed`; any other kind (`notice`, `started`, `finished`, `waiting`, a later one) as its text on a quiet muted
  line, with `pre-wrap` (an `Entry`'s `tone`). **`step` lines are not drawn**: on a phone a turn's tool calls would bury
  the conversation, and `Thinking…` says the bot works.
- **The tail**: while the bot thinks, the working dot, `Thinking…` and a plain `Stop`. It is also the live region that
  tells readers how a send goes (`sendNews`), as the agents' line does.
- **A send** follows the agents': the bubble with its states, the draft emptied, `Retry` and `Edit` on a failure.
  `shownSend` hides a bubble still `sending` once a `you` line newer than the last line held when it was sent has come
  (from the event or a read), so it is never drawn twice.
- **Earlier lines**: the chat reads the last 200 and cannot page back (`bot history` has no `--before`, Upstream
  gaps); when the first read brings 200, `Earlier messages are on the machine.` above the thread.
- **States**: the reading note of `Thread` (`Reading the conversation…`, the reason, `No messages yet`); `This bot is
  no longer on the machine.` and no composer once the list no longer has it; `Send` resting while not connected.
- **One `BotsState` per shown machine**, made in `App.svelte` as TODO's, and **one `BotChat` at a time** in it, kept
  while the same bot is shown, so going back and in again keeps the lines and the draft.
- **`BotChat` holds no `$derived`** (#175): `BotsState.chat` makes it while the bot's screen draws, so Svelte ties any
  `$derived` in it to that screen and, once the screen is gone, gives its last value for ever (`derived_inert`). After
  going back to the list and in again, new lines reached `lines` but the thread kept the old ones until the app
  restarted. `conversation` is a getter over `lines`, and `Thread`'s own `$derived` follows it. Rejected: making the
  chat in `App.svelte`, as an agent's, which would move the route's bot into a file near its 1,000 lines; a new chat on
  each entry, which would lose the draft. Vitest runs Svelte's server build, where nothing freezes, so a test holds the
  rule on the source; the bug and the fix were seen with `BotScreens` mounted in jsdom outside the repo.
- **The two routes in one branch of `App.svelte`**, `BotScreens.svelte` choosing the list or the chat, so
  `App.svelte` stays under 1,000 lines after the merge with #94 (plan of #92).

## The demo

Four bots in `demo/data/bots.json` (Reviewer thinking with one unread, Standup, Librarian, On call), with ids chosen so
the faces take `Bots.png`'s blue, green, violet and amber (`pr-reviewer` 4, `eng-standup` 2, `wiki-librarian` 5,
`sre-on-call` 3; a test in `face.test.ts` holds them), and lines placed in minutes before the demo's clock. `bot
history`, `say` (your line, `thinking`, an answer after the timers an agent's reply uses), `stop` (a `stopped` notice,
`idle`), `seen`, and the `bot` events told once ([Demo](demo.md)).

## Left out

- **Managing bots**: `bot new`, `edit`, `about`, `reset`, `remove`, secrets, asks, chat apps, memory and routines. They
  need forms of their own and have no mockup.
- **A turn's steps**, the held mark on a message sent during a turn, and the `+N new` mark of the agents' thread
  (`unseen` stays `null`).
- **Attaching images and pressing keys** in a bot's chat: a bot takes text.
- **Paging back** past the last 200 lines (Upstream gaps).
- **Notifications** for a bot's answer, and the bots of machines other than the shown one.
- **The wide layout's sidebar** (#94).

## Not checked live

Nothing of #92 ran on a device or a simulator: the list, the face and the bot's chat were reviewed from the code
against `Bots.png` and `Drawer.png`, and the agent's chat by reading the diff of `Agent.svelte`, `Thread.svelte` and
`Composer.svelte` (the markup and styles an agent gets are the ones before). To try on a phone: the list against the
mockup; the keyboard opening and closing in a bot's chat and in an agent's; a send and its bubble giving way to the
line; `Stop`; the dot going when the chat opens.
