# Release Quickstart

This document covers shipping new versions of Zingo to both stores, on both
production and beta channels. [SOP001](sop/SOP001-release.md) says which
commit each release runs on: a prod release is a beta that testers passed,
and a hotfix runs on a release line.

## Channel architecture

Zingo ships as two parallel apps from this single repo:

| Channel | iOS bundle ID | Android applicationId | Display name | App Store / Play presence |
|---|---|---|---|---|
| **Production** | `org.ZingoLabs.Zingo` | `org.ZingoLabs.Zingo` | "Zingo" | App Store / Play Production |
| **Beta** | `org.ZingoLabs.Zingo.Beta` | `org.ZingoLabs.Zingo.Beta` | "Zingo Beta" | TestFlight External / Play Open Testing |

Both apps share the same JS bundle (`app/`, `screens/`, `ui/`),
the same Rust libs (`libuniffi_zingo.so`, `Zingolib.xcframework`, both from
the Prebuilt Bundles that `binding-layer.json` pins), the same
keystores and certificates. They differ only in bundle ID, display name, and
app icon (Beta has a red `BETA` band). The channel is detected at runtime from
the native binary — there is no JS-side toggle.

## Bumping versions

Use `release-prep` to bump version/build numbers for one channel without
touching the other. The script is idempotent: running it with the current
values produces no diff.

```bash
yarn release:prod:prep <version> <build>   # e.g. 2.0.19 308
yarn release:beta:prep <version> <build>
```

What each subcommand touches:

| File | `prod:prep` | `beta:prep` |
|---|---|---|
| `package.json` `version` | ✓ | — |
| `ios/Zingo.xcodeproj/project.pbxproj` (Debug + Release) | ✓ | — |
| `ios/Zingo.xcodeproj/project.pbxproj` (Debug-Beta + Release-Beta) | — | ✓ |
| `android/app/build.gradle.kts` `defaultConfig` | ✓ | — |
| `android/app/build.gradle.kts` flavor `beta` | — | ✓ |

Prod and beta versionCodes/build numbers evolve independently. Same versionName
is fine across channels.

After the bump, `release-prep` prints the suggested commit / push / tag
commands to copy-paste. Pushing the tag triggers the Android Release CI
workflow described below.

## Release order: tag first, then build

The native libs come from the Prebuilt Bundles that `binding-layer.json` pins.
On Android, the app's Gradle build fetches the pinned AAR and resolves it from
the fetched Maven repository. On iOS, `yarn --silent fetch:binding-layer
--platform ios` extracts the pinned `ZingoBindings` package under
`ios/binding-layer`, and the archive packages it from there. The tag only
names the app's own `zm_` half of the descriptor.

The **zingolib** line of the About screen reads
`<zingolib descriptor>-zm_<tag>`, or `-zm_<version>_<hash5>` off a tag, with
`_dirty` for an uncommitted tree. `get_version()` returns the zingolib half,
`zl_<version>_<sixteen commit characters>`, on a release as on any other
commit.
The app build computes the `zm_` half with `scripts/zm_descriptor.mjs`, and
`RPCModule` joins the two:

- Android: `android/app/build.gradle.kts` stores it as the string resource
  `zm_descriptor` when Gradle configures the app.
- iOS: the "Bundle React Native code and images" phase writes it into the
  built app's `Info.plist` as `ZingoMobileDescriptor`.

(The version in the About header, and what the stores show, is unrelated: it
comes from `versionName`/`versionCode` at runtime via
`app/utils/ZingoAppData.ts`.)

The `zm_` half describes the zingo-mobile commit that the app was built at.
Build the app before creating the tag and the About screen shows
`zm_<version>_<hash5>` instead of the tag.

Correct order for any store build:

1. `yarn release:<channel>:prep <ver> <build>`
2. `git commit` the bump
3. `git tag ...` — the tag must exist locally before step 5; push it whenever
4. Build the AAB (Android Studio / gradle) or Archive in Xcode, on the tagged
   commit with a clean tree, so the descriptor is a bare `zm_<tag>`

Anything other than a bare `zm_<tag>` on the About screen means the shipped
app was not built on the tag: `_<hash5>` names the commit it was built at,
and `_dirty` means it was built from an uncommitted working tree.

This only affects the manual store builds. CI builds the tag-triggered APKs
below from a fresh checkout of the tagged commit, and their descriptor is
always clean.

## Tag-triggered Android APKs

Pushing a release tag publishes a set of Android APKs as a GitHub Release.
This is independent from the store uploads — it exists for sideloading,
internal QA distribution, and reproducible per-commit archives.

| Channel | Tag format | GitHub Release |
|---|---|---|
| prod | `zingo-<version>-<build>` | latest release, `prerelease=false`, notes since the previous prod release |
| beta | `zingo-beta-<version>-<build>` | new release, `prerelease=true`, notes since the previous release of any kind |

The `.github/workflows/android-release.yaml` workflow:

1. Checks out the tagged commit in its one job. The Gradle build fetches the
   Binding Layer AAR that the commit's Bundle Pin names, by digest. The AAR
   carries the Rust native libs for the 4 ABIs and their UniFFI Kotlin
   bindings. **No `actions/cache` is read or written for build outputs.**
   The Maven dependency cache is used in read-only mode (artifacts are
   content-addressed and signed).
2. Assembles `assembleProdRelease` or `assembleBetaRelease` with
   `-PsplitApk=true -PincludeUniversalApk=true`.
3. Publishes 5 APKs to the release:
   - `<prefix>-armeabi-v7a-<version>-<build>.apk` (32-bit ARM)
   - `<prefix>-arm64-v8a-<version>-<build>.apk` (64-bit ARM, most modern phones)
   - `<prefix>-x86-<version>-<build>.apk` (32-bit x86, emulators)
   - `<prefix>-x86_64-<version>-<build>.apk` (64-bit x86, emulators)
   - `<prefix>-universal-<version>-<build>.apk` (single APK with all 4 ABIs)

   where `<prefix>` is `zingo` or `zingo-beta`.

These APKs are signed with `debug.keystore`.

## Shipping Production

### iOS

1. `yarn release:prod:prep <ver> <build>`, commit the diff, and create the tag.
2. `yarn --silent fetch:binding-layer --platform ios` — the pinned Binding
   Layer (see [Release order](#release-order-tag-first-then-build)).
3. Open `ios/Zingo.xcworkspace` in Xcode.
4. Select scheme **Zingo**, destination **Any iOS Device (arm64)**.
5. **Product → Archive**.
6. In the Organizer that opens: **Distribute App → App Store Connect → Upload**.
   Signing is Automatic — your account needs to be a member of the team that
   owns the App Store Connect record.
7. Wait ~10-20 min for "build processed" email from Apple.
8. App Store Connect → app "Zingo" → fill **What's New** for the version and
   submit for App Store Review.

### Android

1. `yarn release:prod:prep <ver> <build>` (use the same numbers as the matching
   iOS bump for consistency, even though they're independent under the hood),
   commit, and create the tag.
2. Android Studio → **Build → Generate Signed App Bundle / APK** → AAB. The
   Gradle build fetches the pinned Binding Layer.
3. Point the wizard at the release keystore and enter its passwords (see
   *First-time dev setup* below for where they live).
4. Build variant: **prodRelease**.
5. Output AAB lands under `android/app/prod/release/`.
6. Play Console → app "Zingo" → **Production** → Create new release → upload
   AAB → fill release notes → Review release → Roll out.

CLI equivalents (without local signing config in place, gradle falls back to
the debug keystore — fine for local smoke testing, not for store upload):

```bash
yarn build:release           # universal APK
yarn build:release:split     # per-ABI APKs
cd android && ./gradlew bundleProdRelease   # AAB
```

## Shipping Beta

### iOS (TestFlight External + public link)

1. `yarn release:beta:prep <ver> <build>`, commit, and create the tag.
2. `yarn --silent fetch:binding-layer --platform ios` — the pinned Binding
   Layer (see [Release order](#release-order-tag-first-then-build)).
3. Xcode scheme **Zingo Beta** → **Product → Archive** → **Distribute App →
   App Store Connect → Upload**.
4. After "build processed", in App Store Connect → app "Zingo Beta" →
   **TestFlight**:
   - Click the new build → **Manage** → mark **Missing Compliance** (encryption
     declaration carries over from `Info.plist`, just acknowledge it once per build).
   - **External Testing → Zingo Beta Public** group → **Add Build** → select the
     uploaded build.
   - Fill **Beta App Review** info (description, what to test, "No login
     required" notes) → **Submit for Review**.
5. Apple's review of the **first build of each major version** takes 24-48h.
   Subsequent builds of the same major usually auto-approve.
6. After approval, toggle on the **Public Link** in the External group settings.
   The URL is `testflight.apple.com/join/XXXXXXXX` — share with testers.

### Android (Play Open Testing + public link)

1. `yarn release:beta:prep <ver> <build>`, commit, and create the tag.
2. Android Studio → **Build → Generate Signed App Bundle / APK** → AAB →
   variant **betaRelease**. The Gradle build fetches the pinned Binding Layer.
3. AAB at `android/app/beta/release/app-beta-release.aab`.
4. Play Console → app "Zingo Beta" → **Testing → Open testing → Create new
   release** → upload AAB.
5. Fill **Release notes** (EN at minimum) → **Save → Review release → Roll
   out**.
6. First release of an Open testing track needs Google's content review
   (typically 1-3 days). After approval, share the **opt-in URL** from the
   Open testing → **Testers** tab.

CLI equivalents:

```bash
yarn build:beta:release          # universal APK
yarn build:beta:release:split    # per-ABI APKs
yarn build:beta:release:aab      # AAB (what Play wants)
```

## First-time dev setup

### Android signing
1. Get the release keystore and its credentials from a teammate. Both the
   keystore file and the properties file are gitignored — drop them under
   `android/` at the paths gradle expects (see `android/app/build.gradle.kts`
   for the exact filenames).
2. Without them, `gradle assembleProdRelease` and `assembleBetaRelease` fall
   back to `debug.keystore` — the resulting AAB is not Play-uploadable but is
   usable for local install / smoke testing.

### iOS signing
Sign into the team's Apple ID in Xcode. Automatic Signing provisions both
`org.ZingoLabs.Zingo` and `org.ZingoLabs.Zingo.Beta` on the first Archive of
each variant.

## Architecture cheatsheet

### iOS build configurations
- `Debug`, `Release` → prod
- `Debug-Beta`, `Release-Beta` → beta
- Per-config overrides: `PRODUCT_BUNDLE_IDENTIFIER`, `INFOPLIST_KEY_CFBundleDisplayName`, `ASSETCATALOG_COMPILER_APPICON_NAME`.
- `release-prep` distinguishes channels using `ASSETCATALOG_COMPILER_APPICON_NAME` as the anchor (prod = `AppIcon`, beta = `"AppIcon-Beta"`).
- Two shared schemes: `Zingo.xcscheme`, `Zingo Beta.xcscheme`.

### Android product flavors
- Flavors `prod` and `beta` on dimension `channel`.
- `beta`: `applicationIdSuffix = ".Beta"`, `versionCode` override, `resValue("string", "app_name", "Zingo Beta")`.
- Beta resource overlay: `android/app/src/beta/res/mipmap-*/` (icons with BETA band).
- Hardcoded `app_name` removed from `strings.xml` — provided per-flavor via `resValue`.

### Runtime version
`app/utils/ZingoAppData.ts` derives the displayed version from
`react-native-device-info` at runtime. The displayed string is always
consistent with the binary the user installed, regardless of which channel
the shared JS bundle was prepped against.

The **zingolib** line on the About screen is a different thing entirely: it is
the zingolib descriptor joined to the app build's `zm_` descriptor, see
[Release order](#release-order-tag-first-then-build).

### Known caveats
- **Bundle ID case sensitivity**: both iOS and Android use `.Beta` (capital B). The `applicationIdSuffix` in `build.gradle.kts` is intentionally capital to match what's registered in App Store Connect and Play Console.
- **AAB / APK never committed**: gitignored (`*.aab`, `*.apk`, `android/app/beta/release/`, `android/app/release/`).
- **UniFFI bindings**: the Kotlin and Swift bindings ship compiled inside the pinned Prebuilt Bundles. A Binding Layer change is published by zingolib and pinned with `yarn pin <commit>`.
