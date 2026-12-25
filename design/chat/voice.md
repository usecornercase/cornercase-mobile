# Talking instead of typing

A topic of [Chat](../chat.md): the mic of the composer, what holding, sliding and letting go do, where the voice becomes text, the languages and their models, the permissions, the pauses, and what the phone cannot do.

- **Hold, speak, let go, and it is sent** (#168, decided by the user on 2026-12-15): the voice becomes text on the phone and goes to the agent as a typed answer does, `Sending…` in its bubble, without a stop to read it first. What was heard wrong is seen in the bubble, and the next message corrects it, as with a colleague. Rejected: the text left in the field to review, one more tap for every message, which is what the keyboard's own dictation already gives; sending the audio, which cornercase has no command for.
- **The mic takes `Send`'s place while there is nothing to send**, and stands to its left once there is text or an image (`src/routes/agent/Mic.svelte`, `ComposerShell.svelte`). The issue had it only in `Send`'s place; the layout of #178 leaves room for both, and so a typed line can be finished aloud. Letting go always sends, with text in the field too: what was said goes after it, with the images waiting.
  - **It rests when `Send` would** for any reason but an empty field: a send on its way, an image being attached, an agent `waiting`. An agent that starts to wait while the user speaks refuses text, so what was said stays in the field instead of getting lost.
  - **A bot's chat has it too**, since the two share the capsule.
- **The gesture** (`src/lib/voice.svelte.ts`, a class with its calls, clock and haptics passed in, so its tests run every path):
  - **The red dot, the time and the light tap come once the phone listens**, not when the finger lands: opening the microphone takes a moment, and words said before it would be lost while the screen said it was recording.
  - **Sliding 96 px to the left throws it out**, with a tap in the hand and no message: the user did it on purpose. `Slide to cancel` moves and fades with the finger.
  - **Under 0.4 s it was a tap**: nothing is sent, and a toast says `Hold the mic to talk, and let go to send`. The same toast follows a first permission, since the finger is on the system's dialog by then and not on the mic.
  - **The app leaving the screen, the chat closing or the system taking the touch away** throw it out too. Nothing listens behind another app.
  - **Nothing heard** sends nothing and says so.
  - Rejected: a lock to go on without the finger, and a wave of the voice's level, both left out of the first version.
- **VoiceOver, TalkBack and a hardware keyboard cannot hold**: activating the mic says how it works, and dictation from the keyboard is their way in.
- **The voice never leaves the phone.** Both systems may send audio to their servers unless told otherwise, so each is asked for the recognizer that cannot, and where there is none the voice is not used:
  - **iOS**: `SFSpeechRecognizer` with `requiresOnDeviceRecognition`. Rejected: `SpeechAnalyzer` with `SpeechTranscriber`, newer and made for long audio, since it needs iOS 26 and the app would carry both; worth another look if the quality disappoints.
  - **Android**: `SpeechRecognizer.createOnDeviceSpeechRecognizer`, from Android 12 (API 31). On an older phone, or one without that recognizer, the mic does not show and the composer is as before. Rejected: `createSpeechRecognizer` there, which may send the audio to Google.
  - Rejected for both: the Web Speech API, which Android's WebView does not have and which on iOS decides by itself where the audio goes; a model of our own such as Whisper, hundreds of MB more in the app for what the phone already has.
- **The language is the phone's first one**, and if the recognizer does not have that region, one of the same language (`es-ES` for `es-AR`). The app has no setting for it.
  - **A language whose model is not on the phone**: iOS gives an app no way to get it, so the toast says where: turning on Dictation in Settings downloads it. On Android 13 and later the app asks which languages are there before it listens, which takes some 30 ms, and starts the download, which the system confirms with a dialog of its own and leaves for the Wi-Fi. One already on its way is not asked for again. Listening first and reading the error does not do: the missing model comes as an error after the recognizer says it is ready.
- **The permissions are asked for the first time the mic is held**, never at launch: the microphone, and on iOS speech recognition too. Refused, the toast says where to allow them.
- **Pauses** (`Spoken`, `crates/core/src/voice.rs`): both recognizers are made for a sentence, and a message has several.
  - iOS may start its text again after a pause, keeping only the last sentence, and Android ends its session. The app keeps what was heard before each new start and joins the pieces, in Rust, where tests cover it.
  - On Android the session is segmented (Android 13 and later) and starts again while the finger is down.
  - Letting go waits for the last words up to 8 s, and then sends what there is. An error that comes after something was heard does not lose it: what was heard is sent.
- **Where the code is**: `src-tauri/plugins/voice` listens (Architecture › Plugins of our own), `src-tauri/src/commands/voice.rs` has the four commands (`voice_offered`, `voice_start`, `voice_stop`, `voice_cancel`), and the errors are `VoiceError` in the core. The WebView gets the text and never the audio.

## Checked live, on 2026-12-25

- **Android** (the API 37 emulator, English, the demo machine): the permission, the hint after it, the missing model and the system's dialog to download it, a tap, a slide, and silence. Holding the mic through three sentences with pauses of 3 s between them sent one message with the three. The recognizer was the system's own; the voice was synthetic and came from a file through `EXTRA_AUDIO_SOURCE`, in a build made for that, since the emulator crashes when audio is injected into its microphone.
- **iOS** (a simulator with iOS 27.2, Spanish): the two permissions, the hint after them and the two rows with the mic beside `Send`. No recognizer runs in the simulator (`kLSRErrorDomain` 300), so nothing was transcribed.
- **Not checked**: a real voice through a real microphone on either system, and on iOS all of what follows the permissions, above all what it does with a pause. Left to the user's phones.
