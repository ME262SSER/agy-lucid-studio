# AGY Lucid Studio (`agy-lucid-studio`)

[简体中文](./README.md) | English

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Sister Project: dsh-lucid-studio](https://img.shields.io/badge/Sister%20Project-dsh--lucid--studio-0ea5e9)](https://github.com/ME262SSER/dsh-lucid-studio)

A minimalist full-canvas live video & static image wallpaper plugin for **Google Antigravity 2.x** desktop. Combines **Chromium SVG Liquid Glass optics**, a **bottom-left Context / Speed / Quota status dock**, and a **4-view Token & Cost Monitor Dashboard** — with zero modifications to `app.asar` or official binaries.

> Sister project: If you also use **DeepSeek Harness Desktop**, check out **[dsh-lucid-studio](https://github.com/ME262SSER/dsh-lucid-studio)** for a matching UI and shared wallpaper library.

> [!IMPORTANT]
> **Dark Mode Recommended**: Light Mode in `v1.0.0` is still rough and not recommended (especially in the sister project `dsh-lucid-studio`). **Please enable Dark Mode** for the best Liquid Glass optics and readability.

---

## Highlights

- **Non-Intrusive Native Plugin**: Runs as a standard Antigravity plugin with a local Node.js Sidecar and loopback CDP bridge — official binaries and `app.asar` remain untouched.
- **Full-Canvas Video & Image Wallpapers**: Localhost HTTP `206 Partial Content` byte-range streamer supporting `.mp4`, `.webm`, `.mov`, `.m4v`, and `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.avif`. Includes a 16:9 gallery switcher, drag-and-drop / multi-file import, next/random switch, startup/timed auto-rotation, and optional `ffmpeg` 1080p30 transcoding.
- **Liquid Glass SVG Optics**: Chromium SVG `feDisplacementMap` edge refraction, specular bevel highlights, and diagonal sheen. Static blur applies only to the sidebar and composer so scrolling chat messages and code blocks stay razor-sharp tuned primarily for Dark Mode (Light Mode polish is still in progress).
- **Live Playback, Grading & Framing**: Tune playback speed (`0.25x` – `2.00x`), pause/freeze frame, mute & volume, brightness/contrast/saturation, focal point (`posX` / `posY`), and zoom scale (`mediaScale`) with translucent live preview inside Settings.
- **Bottom-Left Status Dock + Quick Studio Popover**: Displays context occupancy %, draggable auto-compact threshold, one-click compact, streaming decode speed (`tok/s`), and model quota reset countdowns. Collapses into a compact single-line pill and opens a Liquid Glass Quick Studio popover from the gauge icon.
- **4-View Token & Cost Monitor Dashboard**: Overview, Request Logs (with speed & TTFT), Tools & Timing, and All Sessions — supporting Today / 7d / 30d / All ranges and one-click **USD (`$`) / CNY (`¥`)** currency switching, powered by local read-only SQLite session logs.
- **Native Settings Integration + Sidecar UI**: Full controls embedded in **Settings → Lucid Studio**, plus a quick Sidecar auxiliary pane.

---

## Preview

> Demo wallpapers shown in these screenshots are for UI preview only and are not bundled in this repository.

### Live Demo (Snowy Wallpaper + Liquid Glass Sidebar + Collapsible Status Dock)
![Live Demo](./docs/assets/preview-demo.webp)

### 1. Main UI (Snowy Forest Live Wallpaper + Liquid Glass Composer)
![Main UI - Snowy Forest](./docs/assets/preview-home-snow.jpg)

### 2. Main UI (Misty Grass Live Wallpaper)
![Main UI - Misty Grass](./docs/assets/preview-home-grass.jpg)

### 3. 4-View Token & Cost Monitor Dashboard
![Monitor Dashboard](./docs/assets/preview-monitor.jpg)

### 4. Native Settings Gallery & Translucent Live Preview
![Settings Live Preview](./docs/assets/preview-settings.jpg)

---

## Installation & Usage

### Prerequisites

- **Google Antigravity 2.x** desktop app
- **Node.js** (v22+ recommended for built-in `node:sqlite` telemetry; background theming still works without it)
- *(Optional)* `ffmpeg` for one-click 1080p30 MP4 transcoding of heavy videos

### 1. Clone into Antigravity's plugins directory

**Windows (PowerShell)**
```powershell
git clone https://github.com/ME262SSER/agy-lucid-studio.git "$env:USERPROFILE\.gemini\config\plugins\agy-lucid-studio"
```

**macOS / Linux**
```bash
git clone https://github.com/ME262SSER/agy-lucid-studio.git ~/.gemini/config/plugins/agy-lucid-studio
```

### 2. Enable the plugin & launch with a local debugging port

1. Confirm **AGY Lucid Studio** is enabled under Antigravity **Plugins**.
2. The Sidecar mounts the UI via loopback CDP. If the Sidecar badge reports waiting for a debugging port, append the following flag to your Antigravity launch shortcut and restart:
   ```text
   --remote-debugging-port=0
   ```
   (A fixed local port such as `--remote-debugging-port=9222` also works.)

### 3. Import wallpapers

Open **Settings → Lucid Studio** (or click the gauge icon in the bottom-left status dock) and import your own local video/image files.

### Wallpaper Library Resolution

- Uses `AGY_LUCID_STUDIO_MEDIA_DIR` if set;
- Otherwise automatically shares `~/.dsh/dsh-lucid-studio/media` if you also use `dsh-lucid-studio`;
- Otherwise defaults to `~/.gemini/config/agy-lucid-studio/media`.

User configuration is persisted atomically to `~/.gemini/config/agy-lucid-studio/config.json`.

---

## Configuration Reference

| Key | Default | Description |
| --- | --- | --- |
| `enabled` | `true` | Enable or disable the theme |
| `mediaPath` | `""` | Absolute path to active video or image file |
| `dimOpacity` | `0.18` | Canvas dim scrim opacity (`0.00` – `0.85`) |
| `cardOpacity` | `0.20` | AI reply & step card opacity (`0.04` – `0.90`) |
| `bubbleOpacity` | `0.24` | User message bubble opacity (`0.04` – `0.92`) |
| `sidebarOpacity` | `0.20` | Left sidebar frosted opacity (`0.04` – `0.92`) |
| `composerOpacity` | `0.22` | Bottom composer frosted opacity (`0.04` – `0.92`) |
| `blurPx` | `8` | Frosted glass blur radius (`0` – `32` px) |
| `borderRadiusPx` | `20` | Floating corner radius (`8` – `28` px) |
| `pauseOnModal` | `false` | Pause background playback while modals are open |
| `playbackRate` | `1.0` | Video playback speed (`0.25` – `2.00`) |
| `videoPaused` | `false` | Freeze/pause background video playback |
| `muted` | `true` | Mute background video audio |
| `volume` | `0.30` | Background video audio volume (`0.00` – `1.00`) |
| `brightness` | `1.00` | Media brightness filter (`0.30` – `1.80`) |
| `contrast` | `1.00` | Media contrast filter (`0.50` – `1.80`) |
| `saturate` | `1.00` | Media saturation filter (`0.00` – `2.00`) |
| `posX` | `50` | Horizontal focal point percentage (`0` – `100`) |
| `posY` | `50` | Vertical focal point percentage (`0` – `100`) |
| `mediaScale` | `1.00` | Media zoom scale (`1.00` – `2.00`) |
| `rotateOnStartup` | `false` | Switch wallpaper automatically on startup |
| `rotateIntervalMin` | `0` | Timed rotation interval in minutes (`0` = off, max `240`) |
| `rotateOrder` | `"sequential"` | Rotation order (`"sequential"` or `"random"`) |
| `liquidGlass` | `true` | Enable SVG edge refraction & specular bevel highlights |
| `refractionStrength` | `14` | Liquid Glass edge displacement strength (`0` – `40`) |
| `specularIntensity` | `0.72` | Specular rim & highlight intensity (`0.00` – `1.00`) |
| `dockEnabled` | `true` | Show the bottom-left status dock |
| `dockCollapsed` | `false` | Collapse the status dock into a single-line pill |
| `dockPoolPref` | `null` | Preferred quota pool tab index (`null` / `0` / `1`) |
| `autoCompactEnabled` | `false` | Enable automatic context compaction |
| `autoCompactThreshold` | `80` | Auto-compact context threshold % (`40` – `95`) |
| `monitorEnabled` | `true` | Show the Monitor Dashboard nav entry |
| `monitorCurrency` | `"usd"` | Default Monitor Dashboard currency (`"usd"` or `"cny"`) |

---

## Testing

```bash
node --test sidecars/lucid_studio/lucid_studio.test.mjs
```

---

## Credits & Attribution

This project's read-only telemetry engine, loopback helpers, and parts of the status dock & monitor dashboard are reused or adapted from **[hongyanmo/agy-beautify](https://github.com/hongyanmo/agy-beautify)** (MIT License, `Copyright (c) 2026 Kaora (hongyanmo)`).

See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for the exact file provenance table and verbatim upstream MIT license text.

---

## Disclaimer

- **This is an unofficial community plugin and is not affiliated with, endorsed by, or sponsored by Google / Antigravity or DeepSeek.**
- It operates solely through Antigravity's plugin mechanism, local Sidecar, and loopback CDP injection without modifying official binaries or `app.asar`.
- No copyrighted third-party wallpaper videos or official brand logos are included in this repository.

---

## License

Licensed under the [MIT License](./LICENSE).
