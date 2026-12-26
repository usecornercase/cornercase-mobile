# Changelog

Every release adds a section here for its new version. The section becomes the notes of its GitHub Release, so write it for users.

## 0.2.1

Answer your agents by voice, and write with more room. It needs cornercase 0.14.13 or later on your computer.

- **Talk instead of typing.** Hold the mic button in a chat, say your answer and let go to send it, or slide left to throw it away. For a long one, slide up to lock it: talk with your hands free, then tap `Send`. It works with your agents and your bots, and what you say goes after anything you had already typed. The phone itself turns your voice into text, so the audio never leaves it. On Android it needs Android 12 or later and a phone with its own speech recognition.
- **More room to write.** When a message takes more than one line, the buttons move under it and the text takes the whole width.
- **The keyboard closes when you tap `Send`**, so the answer has the whole screen.
- **TODO.** Tap an item to edit its text.
- **Pull requests.** Pull down to refresh and the arrow turns with your finger, then spins while your computer answers.
- **Messages at the top.** Swipe one up to put it away, or tap it as before.
- **Bots.** Fixed: after going back to the list and into a bot's chat again, its new answers did not show until you restarted the app.

## 0.2.0

A new way around the app, and new screens for what your agents did, what is scheduled and what they cost. It needs cornercase 0.14.13 or later on your computer.

- **A side menu.** Open it from the board to switch machines and to reach Agents, Bots, Recap, Scheduled, TODO and Usage. On an iPad, a tablet or a foldable it stays open as a sidebar, and folds to a rail with the counts and the usage ring.
- **First run.** Pair by scanning cornercase's code right away. If a machine does not answer, the app says why. An empty board shows how to start.
- **Usage.** Each account's plan limits, for the machine you have open or for every machine. The colours match cornercase: green, orange from 75 % and red from 90 %. The menu shows the closest limit, and Start shows it under the account you pick.
- **Context.** The chat shows how full the agent's context is. Tap it to see what fills it. From 75 %, a line by the composer keeps it in sight while you scroll.
- **Pull requests.** A chip in the chat shows the workspace's pull request and its checks, and the board marks finished agents with it. The Workspace button keeps the pull request's state while you scroll and opens its tab, with the checks and the pull request's details.
- **Workspace.** Changes and Files are now two tabs of one Workspace screen.
- **Recap.** What your agents did, for now, yesterday and this week.
- **Scheduled work.** Cornercase's queue and its routines. Start can schedule an agent for later.
- **TODO.** A list where you can jot ideas for later.
- **Bots.** A section of their own, with their chat.
- **Board.** Swipe a row to send `Esc` or to close the agent.
- **Chat.**
  - Paste an image into the composer.
  - When you come back to the app, the chat stays where you were and shows `+n new`.
- **Terminal.** An `Enter` key in the row of keys.
- **iPad.** The floating shortcut bar counts as a keyboard, so Start's top bar hides while you type.
- **Android.** The status bar's icons are light on the dark app, even when the system is in light mode.

## 0.1.1

The connection to your computer is now encrypted, and the app reads more from cornercase itself. It needs cornercase 0.14.13 or later on your computer.

- **Pair your machines again.** The app now talks to cornercase over TLS and checks, by the fingerprint in its QR code, that it reached the computer you paired. A machine added with an earlier version shows `Pair this machine again`: in cornercase, open Settings › Remote › Phone app and scan its new code.
- **iPad and tablets.** In a wide window, on an iPad, an Android tablet or a phone in landscape, the board stays on the left and the agent you open shows on the right. It follows Split View, Stage Manager and rotation.
- **The whole conversation, as it is written.** The chat comes from the agent's own record, so older messages are there even after they scrolled off its terminal, and a new answer shows as soon as the agent writes it. After you send, the chat lands at the end, at the start of the new answer.
- **Questions read from the agent.** When an agent asks you something, its question and options come from its own record, whole, instead of from what its terminal shows.
- **Since when, as on your computer.** The board shows how long each agent has been in its status with the times cornercase keeps.
- **Watching leaves your computer alone.** Opening an agent's terminal no longer resizes it in cornercase's window, and opening a finished agent marks it seen, as cornercase's window does, rather than reviewed.
- **Images go with your message.** Attached images reach the agent together with your text, and removing one with `×` takes it back out of the agent's input.
- **Close and reopen.** Closing an agent keeps it saved, and `Reopen` brings it back with its conversation. Only what the confirmation listed is closed.
- **Find the issue to start on.** Search with cornercase's own search, load more with `More issues`, see the issues of every project at once, and add your own words to the issue's prompt.
- **Pick the model.** The start form offers the models each agent has, as cornercase lists them.
- **Safe after a restart.** If cornercase restarts while you have an agent open, the app treats that agent as gone instead of sending your message or keys to whichever agent took its place.

## 0.1.0

The first release: follow, answer and start cornercase's coding agents from your iPhone or Android phone. It needs cornercase 0.13.78 or later on your computer (Linux or macOS).

- **Pair with your computer.** In cornercase, open Settings › Remote › Phone app, then scan its QR code from the phone's **Machines** screen, or paste the code. Add one machine per computer, give it a name and switch between them; the app opens the last one you used.
- **See every agent on one board.** Each agent of your projects shows with its status and for how long it has been in it, the ones that need you first, and the agents they started folded under them. It updates live.
- **Talk to an agent.** Tap an agent to read its conversation and its last message as markdown, see what it is doing right now, and answer it. When it asks a question, its options show as buttons; a row of keys sends `Enter`, `Tab`, the arrows, a digit, `Esc` or `Ctrl-C`. On iPhone, attach images from your photos: they are shrunk on the phone, without their location, and reach the agent with your next message.
- **Open the live terminal.** See the agent's terminal as it runs, fitted to your phone's width, and type into it with the keys a terminal needs.
- **Start new work.** Start an agent with a prompt, in a workspace that is already open or in a new worktree, with the agent, account and model you pick. Or start an agent or a flow on an issue from any tracker cornercase is connected to.
- **Check the changes and the files.** See which files a workspace changed, read each diff and mark it viewed, as cornercase's changes panel does. Browse the workspace's files, read a file or a picture, and search them by name.
- **Close an agent.** Swipe a row left on iPhone, long-press it on Android, or tap `Close agent` on its screen; the app shows what will close and asks before closing it.
- **Try it without a computer running cornercase.** Tap `Try a demo` on the first screen, or under `Add machine` in **Machines**, to open a Demo machine simulated on the phone, marked `DEMO`, with sample agents to read, message, answer, start and close. It uses no network and saves nothing; tap `Leave demo` on the connection bar to go back.
