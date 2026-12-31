# Figurova · Vocabulary Streaks

A local-first vocabulary app with spaced repetition, a three-stage new-word flow and spelling-only reviews. Runs on Windows and Android from a single frontend.

[中文](README.md) · [Download Beta.14](https://github.com/liyifeifigure-pixel/Figurova/releases/tag/v2.0.0-beta.14)

## Download & install

Get the public beta from [Releases](https://github.com/liyifeifigure-pixel/Figurova/releases/tag/v2.0.0-beta.14):

| Platform | File | Notes |
| --- | --- | --- |
| Android | `Figurova_<version>_arm64-v8a.apk` | Android 7.0 (minSdk 24)+; installing over an older build upgrades in place |
| Windows | `Figurova_<version>_x64-setup.exe` | Installer, portrait window 460×860 |

- Desktop and mobile share the same portrait layout
- Everything is stored on device; use Settings → Backup → Export before switching devices

## Features

- **Spaced repetition**: intervals of 1/3/7/14/30/60/120/240 days, queue built from due dates and a daily cap; the day's plan is persisted so re-entering never reshuffles
- **New words in three stages**: pick the meaning → type the word → spelling test (a miss sends you back to the typing loop, retryable)
- **Due reviews**: spelling only — correct passes, wrong counts as a lapse
- **Wordbooks**: eight built-in books (primary / junior / senior / CET4 / CET6 / daily core / Russian CET4 & CET6); import JSON, CSV, TSV or TXT; export supported
- **Challenge mode**: multiple-choice by definition, groups persisted so progress resumes
- **Stats**: today's overview, self-sizing check-in heatmap (4–52 weeks), streak count
- **Themes**: light / dark / follow system, plus two themed packs (aurora, pink-orange); switching plays a circular reveal from the click point
- **Speech**: system speech synthesis on desktop, native TTS on Android
- **Data**: local IndexedDB only — no account, no network; full backup and restore

## Development

Requires Node.js 20+, Rust (MSVC toolchain) and the usual Tauri 2 prerequisites.

```bash
npm install
npm run dev          # frontend only, browser preview (portrait is framed like a phone)
npm run tauri:dev    # full desktop app
```

## Building

### Windows installer

```bat
build.cmd
```

Output: `src-tauri/target/release/bundle/nsis/Figurova_<version>_x64-setup.exe`

### Android APK

Requires JDK 21, Android SDK (platform 36), the NDK and the `aarch64-linux-android` Rust target.

```bat
build-apk.cmd
```

> Must run as administrator: tauri-cli symlinks the compiled `.so` into `jniLibs`, which fails without
> the privilege (`Creation symbolic link is not allowed for this system`).

Output: `src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk`

Initialize the Android project and signing once:

```bash
npm run tauri android init
# then fill keystore path and passwords in src-tauri/gen/android/keystore.properties
```

## Tech stack

- **Shell**: Tauri 2 (WebView2 on Windows, WebView on Android)
- **Frontend**: React 18, TypeScript, Vite 5, Tailwind CSS 3, zustand, React Router (HashRouter)
- **Storage**: IndexedDB (`figurova`, six stores: settings / wordbooks / progress / checkins / plans / challengeGroups)
- **Scheduling**: a small custom scheduler (stage + fixed interval table)
- **Motion**: frame-reveal (button frame expands into a page), theme-reveal (circular theme wipe)

## Layout

```
src/                  frontend
  app/                shell, page template, layout tokens
  pages/              today / library / stats / challenge / settings
  pages/study/        pick, type, spell, review stages
  lib/                storage, wordbook parsing, scheduling, utilities
  modules/            frame-reveal, theme-reveal, scheduler
  stores/             zustand stores (study / wordbooks / ui)
src-tauri/            desktop and Android shell
  src/lib.rs          window, custom protocol, web/ hot reload
  gen/android/        Android project (including MainActivity)
public/wordbooks/     built-in wordbooks
```

## Versioning

- Semantic versioning; pre-release builds use a `-beta.N` suffix
- Android `versionCode` = `2000000 + minutes since 2026-01-01`, strictly increasing so builds upgrade in place
- On desktop, a `web/version.txt` that does not match the executable version is ignored, so a stale frontend folder can never shadow an upgrade

## Privacy

No tracking, no network, no accounts. Wordbooks, progress and check-ins stay on your device.

## License

[MIT](LICENSE)
