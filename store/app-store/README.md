# The App Store listing

What "Cornercase remote" shows on the App Store and tells App Review, in a form that can be applied as it is through
the [App Store Connect API](https://developer.apple.com/documentation/appstoreconnectapi). Version 0.2.0 was
applied through the API on 2026-12-13, as [Applied](#applied) says. The decisions behind it are in [design/releases/app-store.md](../../design/releases/app-store.md).

## The format

- **One JSON file per group of API resources.** Each top-level key is a resource type of the API (`appInfos`,
  `appStoreVersionLocalizations`…), and under it `attributes`, `relationships` and `included` are what goes, as they
  are, into the request's `data.attributes`, `data.relationships` and `included`. The attribute names are those of the
  App Store Connect OpenAPI specification 4.6.
- **Localizations are keyed by locale** (`en-US`): the key is the `locale` attribute when the localization is created.
- **`{ "$file": "<path>" }`** stands for the whole content of that file, relative to this folder, as the attribute's
  string. The long texts live in plain `.txt` files so that what is pasted or sent is exactly the file: no markdown, no
  typographic quotes.
- **`null`** is a value still to fill in at upload time (an id, the reviewer's contact) or an attribute left empty on
  purpose. Ids of the app, its `appInfos`, its `appStoreVersions` and their localizations are looked up at
  upload time and never kept here.
- **`${free}`** in `pricing.json` is the local id that the API's inline creates use, linking the price schedule to the
  price it creates in `included`. `appPricePoints` is not a request's body but what to look for: its `id` goes into
  that price's `appPricePoint`.

## Files, resources and endpoints

| File | Resource | Endpoint |
| --- | --- | --- |
| `app-info.json` › `apps` | content rights: no third-party content | `PATCH /v1/apps/{id}` |
| `app-info.json` › `appInfos` | the app's info: categories | `GET /v1/apps/{id}/appInfos` (the one being edited), then `PATCH /v1/appInfos/{id}` |
| `app-info.json` › `appInfoLocalizations` | name, subtitle, privacy policy URL | `GET /v1/appInfos/{id}/appInfoLocalizations`, then `PATCH /v1/appInfoLocalizations/{id}`, or `POST /v1/appInfoLocalizations` with the `appInfo` relationship |
| `version.json` › `appStoreVersions` | version string, copyright, release type | `PATCH /v1/appStoreVersions/{id}` on the version being prepared, or `POST /v1/appStoreVersions` with `platform` `IOS` and the `app` relationship |
| `version.json` › `appStoreVersionLocalizations` | description, keywords, promotional text, URLs, what's new (What's new) | `GET /v1/appStoreVersions/{id}/appStoreVersionLocalizations`, then `PATCH /v1/appStoreVersionLocalizations/{id}`, or `POST /v1/appStoreVersionLocalizations` |
| `age-rating.json` | the age rating questionnaire | `GET /v1/appInfos/{id}/ageRatingDeclaration`, then `PATCH /v1/ageRatingDeclarations/{id}` |
| `pricing.json` › `appPricePoints` | the price point of a price of 0 in the USA | `GET /v1/apps/{id}/appPricePoints?filter[territory]=USA`, the one whose `customerPrice` is `0.0` |
| `pricing.json` › `appPriceSchedules` | the price: free, with the USA as base territory | `POST /v1/appPriceSchedules`, with that price point's id in `included[0]` and the `app` relationship |
| `pricing.json` › `appAvailabilities`, `territoryAvailabilities` | every territory, and the new ones | `POST /v2/appAvailabilities`, with one `territoryAvailabilities` in `included` for each territory of `GET /v1/territories` |
| `review.json` | App Review Information: contact, sign-in, notes | `GET /v1/appStoreVersions/{id}/appStoreReviewDetail`, then `PATCH /v1/appStoreReviewDetails/{id}`, or `POST /v1/appStoreReviewDetails` with the `appStoreVersion` relationship |
| `screenshots/iphone-6.9/*.png` | the 6.9" iPhone screenshots, in their names' order | `POST /v1/appScreenshotSets` with `screenshotDisplayType` `APP_IPHONE_67` on the en-US version localization, then for each file `POST /v1/appScreenshots`, upload its parts, `PATCH /v1/appScreenshots/{id}` with `uploaded` and the checksum |
| `screenshots/ipad-13/*.png` | the 13" iPad screenshots, in their names' order | the same calls, with `screenshotDisplayType` `APP_IPAD_PRO_3GEN_129` (the 13" iPad's sizes, 2064×2752 and 2752×2064, in OpenAPI 4.6.1) |
| `review/demo.mp4` | the screen recording for App Review, not an app preview | `POST /v1/appStoreReviewAttachments` on the review detail, upload its parts, `PATCH /v1/appStoreReviewAttachments/{id}` with `uploaded` and the checksum |

## Order

1. `app-info.json`: content rights, categories, then the en-US localization.
2. `version.json`: the version (create it or patch the one App Store Connect prepared), then its en-US localization.
3. `age-rating.json`.
4. `pricing.json`: the price point, the price schedule, then availability.
5. `review.json`, with the contact filled in at upload time, then the recording.
6. The screenshots.
7. What has no API (below), then the build: `PATCH /v1/appStoreVersions/{id}/relationships/build`.
8. App Review: `POST /v1/reviewSubmissions` (`platform` `IOS`, the `app`), `POST /v1/reviewSubmissionItems` with the
   version, then `PATCH /v1/reviewSubmissions/{id}` with `submitted: true`.

## A new version

App Store Connect copies the last version's localization, screenshots and App Review details (the contact included)
into a new version, but not the review attachment. So a new version needs: `POST /v1/appStoreVersions`, then `PATCH`
of the en-US localization with `version.json`'s attributes, the build, the notes of `review.json`, the recording again,
any new screenshot set, and the review submission (Order, steps 7 and 8).

## Applied

- **0.1.0**, released on 2026-11-25, before this list was kept. Its listing kept the home page
  as the support URL and the notes of cornercase 0.13.78; the iPhone screenshots only, since its build (2026-11-17)
  came before the iPad layout.
- **0.1.1**, on 2026-12-06 through the API: the version with build 202612062031 (iPhone and iPad), `version.json`'s
  localization with `whatsNew` and `supportUrl` at `/support/`, `review.json`'s notes, the recording, and the 13"
  iPad set (`APP_IPAD_PRO_3GEN_129`, six screenshots); the iPhone set and the contact came from 0.1.0. Submitted to
  App Review the same day. `app-info.json`, `age-rating.json` and `pricing.json` were not sent again, and France is
  out of the territories (Releases › Export compliance).

- **0.2.0**, on 2026-12-13 through the API: the version with build 202612131735 (iPhone and iPad),
  `version.json`'s localization (`description`, `whatsNew`), `review.json`'s notes, the recording taken again, and both
  screenshot sets replaced (six each, the new screens of epic #110). Submitted to App Review the same day.

## Known issues

- **The terminal splits words** in the recording (and in `03-terminal` until 0.1.1) ("but t / he receipt"): the demo's sample has lines
  longer than the phone's columns, and the demo wraps them at the last column, as a terminal does; `Fit to this screen`
  does not change it. Shorter lines in `crates/core/src/demo/data/questions.json` would fix it, out of this listing's
  scope; until then the screenshot is taken again as it is.

## By hand, without an API

- **App Privacy**: "Data Not Collected" (`PRIVACY.md`). The API has no resource for it.

## What's new

`whatsNew` goes from 0.1.1 on: App Store Connect does not take it on a first version. Each version rewrites
`en-US/whats-new.txt` from its section of `CHANGELOG.md`, leaving out what is not about the iPhone or iPad, such as
Android, in plain text.

## Screenshot sizes

The screenshots are 1320×2868, the 6.9" iPhone's display (`APP_IPHONE_67`), which App Store Connect scales down to the
smaller iPhones. App Store Connect may also ask for the "Dynamic Island (medium)" size: check it at upload time, and if
it does, that is one more set from an iPhone 17 Pro or later.

The iPad's are 2752×2064, the 13" iPad's display in landscape, the layout the app shows best there (two panes), from
which App Store Connect scales down to the smaller iPads. Check at upload time whether it also asks for an 11" set.

## Regenerating the screenshots and the recording

On a Mac with Xcode and the iOS simulator runtime (`CLAUDE.md`), only in the demo, never with a real machine paired.
With other simulators booted, give `simctl` the UDID, never `booted`.

1. **The simulator**, kept for the next version: "cornercase store 6.9", an iPhone 17 Pro Max on iOS 27.2, whose
   display is 1320×2868. If it is gone: `xcrun simctl create "cornercase store 6.9"
   com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro-Max com.apple.CoreSimulator.SimRuntime.iOS-27-2`, which prints
   the new UDID; `xcrun simctl list devices | grep "cornercase store"` finds it later.
2. **In English**: a new simulator takes the Mac's language, and the status bar then reads `09:41`, the keyboard and the
   spell checker another language. `xcrun simctl spawn <UDID> defaults write -g AppleLanguages -array en-US`, the same
   with `-g AppleLocale -string en_US` and `-g AppleKeyboards -array "en_US@sw=QWERTY;hw=Automatic"`, then `xcrun simctl
   shutdown <UDID>` and `xcrun simctl boot <UDID>`.
3. **The app** with `dist/` embedded and no Vite server: `pnpm build && LANG=en_US.UTF-8 pnpm tauri ios dev "cornercase
   store 6.9" --no-watch --features tauri/custom-protocol --config '{"build":{"beforeDevCommand":"","devUrl":null}}'`,
   on a clean install with no machines. It ends once the app is deployed. Afterwards `git checkout
   src-tauri/gen/apple`, which `ios dev` rewrites. The demo is not kept: each launch opens on the empty screen,
   `Pair your computer`.
4. **The status bar**, again after every boot: `xcrun simctl status_bar <UDID> override --time 9:41 --batteryState
   charged --batteryLevel 100 --wifiBars 3 --cellularBars 4`.
5. **Moving through the app** with no Simulator.app: a throwaway XCUITest target, outside the repository, that
   attaches to `dev.usecornercase.mobile` and taps by accessibility label (`Try a demo`, `Show 2 subagents`,
   `Terminal`, `Workspace` with its tabs `Changes` and `Files`, `Start`, `Leave demo`) or by point, built once with
   `xcodebuild build-for-testing` and run with `test-without-building`.
6. **Each screen**: `xcrun simctl io <UDID> screenshot --type=png <file>`, once the screen has settled.
   For the iPad, "cornercase store 13", an iPad Pro 13-inch (M5) on iOS 27.2 (`xcrun simctl create "cornercase store
   13" com.apple.CoreSimulator.SimDeviceType.iPad-Pro-13-inch-M5-12GB com.apple.CoreSimulator.SimRuntime.iOS-27-2`),
   set up as in steps 2 to 4, the probe turns the device to landscape (`XCUIDevice.shared.orientation`) and writes
   `XCUIScreen.main.screenshot()` itself (its folder passed as `TEST_RUNNER_SHOTS`). Those PNGs are RGB but stored
   portrait with an EXIF orientation: `sips -r 270` turns them into 2752×2064, then step 7 drops their `eXIf` and
   `iTXt`. A preview made with `sips -Z` from the raw file follows the EXIF and comes out turned; preview the final file.
   Since 0.2.0 the iPad's set (in landscape the sidebar is open, beside the board):
   - `01-board`: the sidebar, the board and "Add Apple Pay to the checkout" chosen, with its pull request and context
     chips and the dot on `Workspace`.
   - `02-chat`: "Fix rounding in the cart totals", whose question card is waiting.
   - `03-pull-request`: "Add Apple Pay to the checkout" › `Workspace`, which opens on `PR`: `#41` and its checks.
   - `04-changes`: its Changes › `src/checkout/PaymentForm.tsx`.
   - `05-recap`: Recap from the sidebar, `Now`.
   - `06-usage`: `All limits`, the demo machine's accounts.

   The iPhone's, since 0.2.0:
   - `01-board`: the demo's board with `Show 2 subagents` open.
   - `02-chat`: "Fix rounding in the cart totals", whose question card is waiting.
   - `03-menu`: the side menu, from the board's menu button, with the usage footer.
   - `04-pull-request`: "Add Apple Pay to the checkout" › `Workspace` › `PR`.
   - `05-recap`: Recap, `Now`.
   - `06-usage`: `All limits` from the menu.

   Until 0.1.1 both sets were the board, the chat, the terminal, the changes, Start and the files.

   If the board comes out with the Dynamic Island drawn black, take it again after scrolling the board up a little.
7. **No alpha**: simctl's PNGs are RGBA, every pixel opaque. Each one is rewritten as 8-bit RGB (`colorType` 2) with
   only `IHDR`, `sRGB`, `IDAT` and `IEND`: no `tRNS`, no EXIF. Dropping the alpha loses nothing, which `sips` cannot do
   without going through JPEG. A few lines with Python's `zlib` and `struct` do it.
8. **The recording**, `review/demo.mp4` (taken again for 0.2.0, whose first screen changed):
   - Relaunch the app so that it opens on the empty screen, `Pair your computer`.
   - `xcrun simctl io <UDID> recordVideo --codec=h264 raw.mp4` in the background, waiting for `Recording started` on
     its stderr.
   - The XCUITest goes through the script: `Try a demo`, the board, the waiting agent, the answer `Round the total`,
     `Terminal`, back, `Leave demo`. Before each tap it waits for the screen to show (`waitForExistence`: the question
     card, `claude is working…` then `Idle`, the terminal's `✔ Rounding: Round the total`), then a little longer so that
     the card can be read and the terminal stays a few seconds; without those waits a take can miss them.
   - Look at a frame every half second before keeping it: each step has to be on screen, with nothing still for long.
   - Stop the recording with SIGINT.
   - `avconvert --source raw.mp4 --preset Preset1920x1080 --output demo.mp4 --start <s> --duration <s>`: `--start`
     cuts the seconds before the first tap, and `--duration` the still seconds after `Leave demo`. The output is
     884×1920 H.264, with no audio and none of the source's metadata, which `avconvert` filters. It must stay under 60 seconds; the one here is 40 seconds and 3.7 MB, from
     second 11.5 of the raw recording.
