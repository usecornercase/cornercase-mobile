# The Google Play listing

A topic of [Releases](../releases.md): what "Cornercase remote" shows on Google Play, and how the Android app reaches it
(071, decided on 2026-11-24).

Code: `store/google-play/` (the texts, the icon, the feature graphic and its HTML, the phone screenshots),
`scripts/store.test.ts`, the `aab` steps of `.github/workflows/release.yml`.

## The app on Play

- **"Cornercase remote"**, package `dev.usecornercase.mobile`, free, at
  `https://play.google.com/store/apps/details?id=dev.usecornercase.mobile`. In production on 2026-12-11, after a
  closed test of 12 testers for 14 days, which Play asks of a new personal developer account before production.
- **Play App Signing with the same key as the APK on GitHub** (the user's decision): the release keystore is both the
  upload key and the app signing key, so a phone that installed the APK from a Release updates from Play without
  uninstalling, and keeps its machines, and the other way round. A key made by Play would have split the two: Android
  installs an update only when it is signed with the same key.
- **The listing is applied by hand in Play Console**, which also holds what has no file here: Data safety, the content
  rating questionnaire, the target audience and the testers. There is no Play Developer API client in the repository:
  one listing in one language is quicker to paste than a service account is to set up.

## The bundle

- **An AAB beside the APK, from the same build**: Play takes only AABs for new apps. `release.yml` runs
  `tauri android build --apk --aab` for `aarch64` and `armv7`, the APK's two, so the phones Play serves are those the
  APK serves; it signs the AAB with `jarsigner` and the release keystore, in the same step and from the same secrets as
  the APK, and checks that `jarsigner -verify` says `jar verified.` (`-strict` would fail on the self-signed key, which
  is what an upload key is).
- **The AAB is an artifact, not a Release asset** (`cornercase-<version>-aab`, on a tag and on `workflow_dispatch`): it
  is for Play Console, and a phone cannot install it, so on the Release it would only stand in the way of the APK. It
  is uploaded to Play Console by hand, like the iPhone build to App Store Connect.
- **The `versionCode` is the version's plus one**, written in `tauri.conf.json` (Releases › The version), so every
  release has a higher one, as Play requires. The first bundle was built and signed by hand on the owner's Mac, before
  the workflow made it, from 0.1.0 with the code 1001, which is why the codes are one above what Tauri derives.
- **No `android.software.leanback`**: `android init` declares it, which offers the app to Android TV and makes Play
  Console ask for TV screenshots and a TV review. Cornercase remote is a phone app; tablets are 062.

## The listing

- **The texts start from the App Store's** (`store/app-store/en-US/description.txt`), with "your phone" where that
  one says iPhone or iPad. Plain ASCII, like those, since Play shows the text as it is. The title is the App Store
  name; the short description is a new line, within Play's 80 characters.
- **The same cornercase version as the App Store listing**: the test reads the "cornercase X or later" of both
  descriptions and fails when they differ, so a release that raises it cannot leave one store behind.
- **The screenshots come from the demo** on the `cornercase_api37` emulator, like the iPhone ones from the
  simulator: six JPEGs of 1080 × 1920, the same screens in the same order. Since 0.2.0 the emulator is set with `adb shell wm size 1080x1920` and `wm density 360` (about 853 dp tall, like a phone in a 9:16 frame; at the Pixel 8's 420 the chat's question and keys covered its header), the status bar in System UI's demo mode at 9:41, the app driven with `adb shell input tap`, and each PNG from `adb exec-out screencap -p` saved as JPEG by ffmpeg (`-q:v 2`). The icon is the app's at 512 × 512; the
  feature graphic, 1024 × 500, is `feature.html` rendered in a browser.
- **A tablet set since 0.2.0** (`screenshots/tablet/`, asked by the user on 2026-12-13): six JPEGs of 2560 × 1440 in
  landscape from the demo on the `cornercase_tablet` emulator (a Pixel Tablet, density 320), the iPad's six screens:
  the sidebar beside the board and an agent, the waiting chat, the pull request, the changes, Recap and Usage. One set
  serves both of Play's tablet slots, 7" and 10", since 16:9 at 2560 px is within both. Rejected: none, as until 0.1.1,
  now that the app has a tablet layout (062) and the screens to show in it.
- **The test holds them to Play's limits**: 30, 80 and 4,000 characters, 2 to 8 screenshots of 320 to 3,840 pixels a
  side with the long one at most twice the short one, the icon of 512 × 512 under 1 MB and the feature graphic's size.
