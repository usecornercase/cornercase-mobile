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
- **Nothing for Android TV**: `android init` declares the `android.software.leanback` feature and puts
  `LEANBACK_LAUNCHER` on the main activity, which offer the app to Android TV and make Play Console ask for TV
  screenshots and a TV review. Cornercase remote is a phone and tablet app, so both are gone: the feature in 071 and the
  launcher category after it, which 0.1.1's bundle still carried.

## The listing

- **The texts start from the App Store's** (`store/app-store/en-US/description.txt`), with "your phone" where that
  one says iPhone or iPad. Plain ASCII, like those, since Play shows the text as it is. The title is the App Store
  name; the short description is a new line, within Play's 80 characters.
- **The same cornercase version as the App Store listing**: the test reads the "cornercase X or later" of both
  descriptions and fails when they differ, so a release that raises it cannot leave one store behind.
- **The screenshots come from the demo** on the `cornercase_api37` emulator, like the iPhone ones from the
  simulator: six JPEGs of 1080 × 1920, the same screens in the same order. The icon is the app's at 512 × 512; the
  feature graphic, 1024 × 500, is `feature.html` rendered in a browser.
- **One tablet set for both of Play's tablet slots** (7" and 10"): six landscape JPEGs of 2560 × 1440, 16:9 as Play
  asks of tablets, the iPad's six screens in the same order, so the listing shows the two-pane layout of #95. They come
  from the demo on the `cornercase_tablet` emulator: a Pixel Tablet whose screen is set to 2560 × 1440 at density 320
  (1280 × 720 dp), with a hardware keyboard so that no soft keyboard covers the Start form. At 720 dp the chat's
  question card leaves room for one line of the agent's message, and the Start form shows from Own worktree down, with
  the prompt filled and its button; the iPad's taller screen shows both whole. Density 280 was tried for more room and
  rejected: the app laid the page out taller than the screen there, under the navigation bar.
- **The test holds them to Play's limits**: 30, 80 and 4,000 characters, 2 to 8 screenshots of 320 to 3,840 pixels a
  side with the long one at most twice the short one for the phone, 16:9 and 1,080 to 7,680 pixels a side for the
  tablet, the icon of 512 × 512 under 1 MB and the feature graphic's size.

## Regenerating the tablet screenshots

1. **The emulator**, kept for the next version: `avdmanager create avd -n cornercase_tablet -d pixel_tablet -k
   "system-images;android-37.0;google_apis;arm64-v8a"`, then in `~/.android/avd/cornercase_tablet.avd/config.ini`
   `hw.lcd.width=2560`, `hw.lcd.height=1440`, `hw.lcd.density=320`, `hw.initialOrientation=landscape` and
   `hw.keyboard=yes`. Start it with `emulator -avd cornercase_tablet -no-snapshot -no-audio -no-window`.
2. **The system**: `settings put system accelerometer_rotation 0` and `user_rotation 0` (the screen's own landscape),
   `cmd uimode night yes` before the app starts, so the status bar's icons are light, and SystemUI's demo mode for a
   9:41 clock, a full battery, one Wi-Fi icon and no notifications (`am broadcast -a com.android.systemui.demo -e
   command …`: `clock -e hhmm 0941`, `battery -e level 100 -e plugged false`, `network -e wifi show -e level 4 -e
   fully true`, `network -e mobile hide -e nosim hide`, `notifications -e visible false`).
3. **The app**, on a clean install with `dist/` embedded: `pnpm build && pnpm tauri android dev cornercase_tablet
   --no-watch --features tauri/custom-protocol --config '{"build":{"beforeDevCommand":"","devUrl":null}}'` (the AVD's
   name, not `emulator-5554`, which the CLI does not find), then `git checkout src-tauri/gen/android` if it rewrote
   anything. Only the demo: `Try a demo`.
4. **Moving through it**: `adb shell uiautomator dump` lists the WebView's labels and bounds (a board row's text is
   its whole line, "Working Add Apple Pay to the checkout …"; the agent's tools are `Terminal`, `Changes`, `Files` and
   `New agent`), and `adb shell input tap` taps their centres. The screens are the iPad's (store/app-store/README.md ›
   Regenerating), with `New agent` for 05-start, the prompt typed with `adb shell input text`, and the page scrolled
   up 100 px on 06-files so that `package.json` clears the navigation bar.
5. **Each screen**: `adb exec-out screencap -p`, then `sips -s format jpeg -s formatOptions 90` into
   `store/google-play/screenshots/tablet/`.
