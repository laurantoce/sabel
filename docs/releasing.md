# Releasing

One version, in `package.json`. The web build shows it in Settings, and the Android build derives
`versionName` (the same string) and `versionCode` (`major * 10000 + minor * 100 + patch`) from it
in `android/app/build.gradle`. A release is a git tag `v<version>`.

## Cut a release

1. Set the new version: `npm version 0.2.0 --no-git-tag-version` (semver, three numbers).
2. Commit it, merge to `main`, check that CI passes.
3. Tag and push: `git tag v0.2.0 && git push origin v0.2.0`.

The workflow `.github/workflows/release.yml` checks that the tag equals the `package.json`
version, runs check, tests and build, syncs Capacitor, builds a signed `assembleRelease` APK and
creates the GitHub release with `sabel-v0.2.0.apk` attached. The Android app finds it through
`releases/latest`, which counts only published releases (not drafts or pre-releases) and needs an
`.apk` asset.

The web app is separate: `.github/workflows/pages.yml` builds it with `BASE_PATH=/<repo>` and
deploys it to GitHub Pages on every push to `main` (enable once under Settings → Pages → Source:
**GitHub Actions**). Whenever a new build is deployed, the service worker of people who already
use it installs the new files in the background and shows "New version · Update".

## Cut-out model assets (once, and whenever models change)

The two on-device cut-out models (`u2netp-fp16.onnx` and `sabel-garments-int8.onnx`, plus
`credits-train.csv`) are kept out of git and out of the APK. Publish them as a GitHub release
tagged `cutout-v1` (marked as a pre-release so Android's `releases/latest` check keeps pointing
to app versions):

```
gh release create cutout-v1 \
  ../sabel-cutout/runs/u2netp-fp16.onnx \
  ../sabel-cutout/runs/mobile-full/sabel-garments-int8.onnx \
  ../sabel-cutout/runs/mobile-full/credits-train.csv \
  --title "Cut-out models v1" --prerelease \
  --notes "On-device cut-out models (Apache-2.0) and Fashionpedia photo credits."
```

`.github/workflows/pages.yml` downloads those files into `build/cutout/` during every Pages
deploy, so both the web app and the Android APK can fetch them over HTTPS with CORS
(`Access-Control-Allow-Origin: *`, which GitHub release redirects do not provide).

## The signing key (once)

Android installs an update only when it is signed with the same key as the installed app.

```
keytool -genkeypair -v -keystore sabel.jks -alias sabel -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 sabel.jks   # macOS: base64 -i sabel.jks
```

Add four repository secrets (Settings, Secrets and variables, Actions):

| Secret                      | Value                   |
| --------------------------- | ----------------------- |
| `ANDROID_KEYSTORE_BASE64`   | the base64 output above |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password   |
| `ANDROID_KEY_ALIAS`         | `sabel`                 |
| `ANDROID_KEY_PASSWORD`      | the key password        |

Keep `sabel.jks` and its passwords in a password manager, outside the repository.

**If the key is lost**, no update can ever be installed over the existing app: users have to
uninstall first, and uninstalling deletes the wardrobe on the device. Tell users to export a
backup (Settings, Export) before that. The key is why this is worth saving carefully.

Local release builds: set `ANDROID_KEYSTORE_PATH` (a file path) and the other three variables
named like the secrets before running `./gradlew assembleRelease` in `android/`. Without them the
build is unsigned and cannot be installed.

## How the Android app updates

On start, at most once a day, and only when Settings, Check for updates is on (the default), the
app asks `https://api.github.com/repos/<UPDATE_REPO>/releases/latest` (`UPDATE_REPO` is in
`src/lib/updates/config.ts`). This is the only request the app makes without AI or sync. A 404
(a private repository), an error, or being offline is silent. If the release is newer and has an
`.apk`, the banner offers it; Update opens the download in the system, Android downloads it and
the user taps Install (the first time, Android asks to allow installs from the browser).
Dismissing the banner remembers that version; a newer one shows again.

Not built: installing inside the app. That needs `REQUEST_INSTALL_PACKAGES`, a `FileProvider`, a
native plugin that downloads the file and starts the package installer, and the user granting
"install unknown apps" to Sabel. It adds code, a permission and a Play Store policy question for
little gain over the system download, so it waits until it is asked for.
