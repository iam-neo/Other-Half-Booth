# Other Half Booth

> **4 poses · 1 song · 2 cities** — An offline-first, beat-synced split-screen photo booth.

**Other Half Booth** is a clean, modernized, **100% offline** reconstruction of the *other half* split-frame musical photo booth. Two people capture four black-and-white photo booth frames synchronized to the chorus of *"Last Christmas"* — one person shoots the left half of every frame, shares a booth link or `.otherhalf.json` file, and a friend finishes the right half on the exact same musical beats, complete with a folding paper heart across Photo 1, a physical brushed-metal printer ejection animation, full-screen lightbox view, and a `1080×1920` story poster export.

---

## Table of Contents

- [Project Overview](#project-overview)
- [What Was Rebuilt & Improved](#what-was-rebuilt--improved)
- [How a Booth Session Works](#how-a-booth-session-works)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Quick Start (Running Offline)](#quick-start-running-offline)
- [Developer Setup & Build](#developer-setup--build)
- [Offline Sharing & Local Storage](#offline-sharing--local-storage)
- [Booth Options & Customization](#booth-options--customization)
- [Known Limitations](#known-limitations)

---

## Project Overview

The original application (`reference/index.original.html`) was captured from browser DevTools inspection as a single 633 KB HTML document with inline styles, inline scripts, an embedded M4A song clip, Google Fonts links, MediaPipe CDN imports, a missing `heart.mp4` video reference, and a remote `/api/booth` backend dependency.

This project reverse-engineers every visual, audio, timing, and image-processing detail and rebuilds it into a modular TypeScript + React application that runs **completely without an internet connection** — zero remote fonts, zero CDN scripts, and zero external API calls.

---

## What Was Rebuilt & Improved

### Preserved Original Experience
- **Editorial Design & Typography**: Exact `--cream` (`#EDE8E0`), `--paper` (`#FBF9F4`), `--ink` (`#161412`), and `--graphite` (`#3A3734`) palette paired with local **Archivo** variable fonts (`wdth` 62–125, `wght` 100–900) and torn-paper polygonal borders.
- **Beat-Synced Musical Capture**: 3-2-1 countdown (`800 ms` steps), followed by 4 automatic shots timed precisely to `[3.35s, 7.8s, 13.1s, 16.7s]` (`end: 16.9s`) of the embedded song track (`src/assets/song.m4a`), with live caption cues and a 4-segment progress tracker.
- **Silver-Halide B&W Developing Pipeline**: Exact pixel pipeline (`src/utils/filmDevelop.ts`) with `0.6px` softness, `10px` highlight bloom, `1%–99.7%` percentile auto-levels, gamma (`1.18`) + smoothstep S-curve contrast, elliptical vignette, triangular film grain, dust specks, and 5-stop warm-neutral LUT.
- **Procedural Sound Effects**: Web Audio API synthesizer (`src/utils/soundEffects.ts`) generating countdown beeps, shutter clicks, printer motor whir, tray landing tap, and paper fold rustle.
- **Physical Printer & Exports**: Brushed-metal printer stage with blinking LED, 4-tug strip ejection animation, film developing fade, tray drop bounce, click-to-skip, interactive lightbox (`1484×2964` PNG strip), chrome star sticker, and `1080×1920` story poster (`compositePoster`).

### Offline & UX Upgrades
- **Zero External Network Dependencies**: Bundled `@fontsource-variable/archivo` `.woff2` files, `song.m4a`, and local `@mediapipe/tasks-vision` WASM + `hand_landmarker.task` inside the project.
- **IndexedDB Persistence (`otherhalf-db`)**: Replaced the 5 MB `localStorage` limit (which crashed after a few `720×720` photo booths) with durable IndexedDB storage and automatic migration of any legacy `otherhalf:*` keys.
- **Instant Multi-Tab Reveal (`BroadcastChannel`)**: Completing the friend's half in another tab immediately triggers the live shutter reveal and strip printer in the waiting host tab.
- **Portable `.otherhalf.json` Export & Import**: Share half-finished or completed booths across air-gapped devices offline via USB, AirDrop, or local file transfer.
- **Camera-Free Fallbacks**: When no physical webcam is attached or camera access is blocked, switch cleanly to **Upload Photos** (1–4 images) or **Sample Pose** mode so every feature stays usable and testable.
- **Bug Fixes Over Original Dump**:
  - Fixed `"null..."` broken share links and `history.replaceState` behavior on `file://` URLs.
  - Fixed `Try sending again` (`#resendBtn`) omitting the `heart` coordinates on retry.
  - Fixed same-browser friend testing (`Open friend's half` uses `&as=guest` instead of getting trapped on the host waiting screen).
  - Eliminated noisy 404 console errors from the missing external `heart.mp4` file while keeping local `.mp4`/`.webm` chroma-key support in **Options**.

---

## How a Booth Session Works

```text
  [Host: Start ♥]
        │
        ▼  3-2-1 countdown + 4 beat-synced shots (Left Half)
  [Develop B&W + Save to IndexedDB / Local Server]
        │
        ├──► Share Link (?b=id) ──► Open in second tab / LAN device
        │                                    │
        └──► Export .otherhalf.json ─────────┤
                                             ▼
                             [Friend: Sees Left Half + Live Right Half]
                                             │
                                             ▼  4 beat-synced shots + Paper Heart on Frame 1
                             [Strip Prints from Brushed-Metal Slot]
                                             │
                                             ▼
                     [Lightbox Preview · Save Strip PNG · Save 1080×1920 Poster]
```

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| UI Framework | React 19 + TypeScript 5.8 |
| Build Tooling | Vite 6 + `vite-plugin-singlefile` |
| Styling | Tailwind CSS v4 + custom CSS (`Archivo` variable font) |
| Icons | Lucide React |
| Offline Fonts | `@fontsource-variable/archivo` (local `.woff2`) |
| Offline Hand Detection | `@mediapipe/tasks-vision` + local WASM + `hand_landmarker.task` |
| Local Persistence | IndexedDB (`otherhalf-db`), `localStorage` (settings), `BroadcastChannel` |
| Local Server (Optional) | Zero-dependency Node.js (`server.mjs`) with JSON file store |
| Cloud Deployment (Optional) | Vercel Serverless Function (`api/booth.ts`) + Vercel Blob (`@vercel/blob`) |

---

## Project Structure

```text
photo/
├── api/
│   └── booth.ts                    # Vercel serverless /api/booth endpoint (Vercel Blob)
├── index.html                      # Vite application entry HTML
├── launch.bat                      # Windows one-click offline server launcher
├── server.mjs                      # Zero-dependency static + /api/booth LAN server
├── vercel.json                     # Vercel Vite + serverless build config
├── package.json
├── vite.config.ts
├── tsconfig.json
├── public/
│   └── mediapipe/                  # Bundled offline WASM files + hand_landmarker.task
├── reference/
│   └── index.original.html         # Preserved backup of the original inspected webpage
├── src/
│   ├── App.tsx                     # Main booth state machine, beat loop & reveal flow
│   ├── main.tsx
│   ├── vite-env.d.ts
│   ├── assets/
│   │   └── song.m4a                # Extracted 17s chorus audio track
│   ├── components/
│   │   ├── IntroPanel.tsx          # Left editorial column, buttons, export/import & camera fallback
│   │   ├── LightboxModal.tsx       # Full-resolution strip viewer & PNG download
│   │   ├── LyricTracker.tsx        # Right-side lyric cue & 4-segment beat progress bar
│   │   ├── PhotoBoothStrip.tsx     # 4-slot torn strip, live camera frame, grain & folding heart
│   │   ├── ResultsView.tsx         # Brushed-metal printer hardware & ejection animation
│   │   ├── SavedBoothsDrawer.tsx   # IndexedDB booth history & file manager
│   │   └── SettingsModal.tsx       # Source picker, audio, heart detection & caption editor
│   ├── constants/
│   │   └── booth.ts                # Beat timings, strip dimensions, view copy & defaults
│   ├── hooks/
│   │   └── useCamera.ts            # Webcam stream, camera switcher, upload & sample fallbacks
│   ├── services/
│   │   └── boothStorage.ts         # IndexedDB, BroadcastChannel, /api/booth & .otherhalf files
│   ├── styles/
│   │   └── index.css               # Local Archivo @font-face, Tailwind & booth styles
│   ├── types/
│   │   └── booth.ts                # Shared TypeScript interfaces
│   └── utils/
│       ├── filmDevelop.ts          # B&W develop shader, strip builder, poster & synthetic poses
│       ├── heartDetection.ts       # Offline MediaPipe HandLandmarker & chroma-key helper
│       └── soundEffects.ts         # Web Audio API shutter, beep, whir, tap & paper SFX
└── dist/
    ├── index.html                  # Self-contained offline production HTML bundle
    └── mediapipe/                  # Copied offline MediaPipe assets
```

---

## Quick Start (Running Offline)

### Option 1: One-Click Local Server (Recommended)

Double-click **`launch.bat`** (Windows), or run:

```bash
npm start
```

This runs `server.mjs --open`, starts an offline server at **`http://localhost:4173`**, and opens your browser automatically.

**Why this option is recommended:**
- Modern browsers allow full **live webcam (`getUserMedia`)**, **clipboard copy**, **IndexedDB**, and **local MediaPipe WASM** on `http://localhost`.
- If another device (phone or laptop) is on the **same offline Wi-Fi network**, `server.mjs` also prints a LAN address (e.g. `http://192.168.1.25:4173`) and enables local `/api/booth` sync stored in `data/booths/`.

### Option 2: Open `dist/index.html` Directly (`file://`)

Because `vite-plugin-singlefile` inlines all JS, CSS, `Archivo` fonts, and `song.m4a` into **`dist/index.html`**, you can also open `dist/index.html` directly in Chrome or Edge with **no server running**.

> **Note on `file://` browser security:** Chromium blocks live webcam (`getUserMedia`) and `fetch` for WASM files on `file://` URLs. On `file://`, use the built-in **Upload Photos** or **Sample Pose** modes together with **Open friend's half** or **`.otherhalf.json`** file export/import.

---

## Developer Setup & Build

Requires **Node.js 18+** (verified on Node `v24.15.0`). Internet is only needed once if `node_modules/` has not been installed yet.

```bash
# 1. Install dependencies (only needed once)
npm install

# 2. Type-check TypeScript
npm run typecheck

# 3. Build the standalone offline production bundle into dist/
npm run build

# 4. Run the offline local server (with optional --open flag)
npm start

# Optional: run Vite dev server during development
npm run dev
```

---

## Offline Sharing & Local Storage

| Mode | How to Share | Where Data Lives |
| --- | --- | --- |
| **Same Browser / Two Tabs** | Click **Open friend's half** (or copy link) | `IndexedDB` (`otherhalf-db`) + instant `BroadcastChannel` sync |
| **Same Offline Wi-Fi (2 Devices)** | Start `launch.bat` / `npm start` and open printed LAN URL on second device | Local JSON files in `data/booths/<id>.json` |
| **Air-Gapped / Different Cities (No Server)** | Click **Export file** (`.otherhalf.json`) and **Import** on the other device | Portable JSON file containing 4 JPEG frames & metadata |
| **Online Across Cities (Vercel)** | Deploy to Vercel with Vercel Blob attached and send the `https://...?b=...` link | Cloud storage via `api/booth.ts` (`booths/<id>/host.json` & `guest.json`) |

You can view, resume, export, or delete any saved strip anytime from the **`Booths (N)`** pill in the bottom bar.

---

## Deploying to Vercel (Online Cross-City Links)

The project includes [api/booth.ts](api/booth.ts) and [vercel.json](vercel.json) so you can deploy directly to Vercel and share `?b=...` links with a friend in another city:

1. Push this project to a Git repository (or deploy with `vercel`).
2. In your Vercel project dashboard, go to **Storage → Create Database → Blob** (either Public or Private store works) and connect it to the project. Vercel automatically sets `BLOB_READ_WRITE_TOKEN`.
3. Trigger a redeploy so the serverless function picks up the Blob environment variable.

Once deployed with Blob connected, the status pill displays **`online · link sharing ready`**, and any `https://your-site.vercel.app/?b=<id>` link works across different cities, browsers, and mobile devices. If Blob is not attached yet, the app safely falls back to local offline mode.

---

## Booth Options & Customization

Open the **`Options`** pill in the bottom bar to configure:
- **Capture Source**: Switch between **Webcam** (with multi-camera device selector), **Photos** (upload 1–4 images), or **Sample** (synthetic studio pose generator).
- **Music & Booth Sounds**: Toggle Web Audio sound effects on/off and adjust song playback volume.
- **Paper Heart Sticker (Photo 1)**:
  - **Always on** *(original default)* — always folds and attaches the paper heart on Frame 1.
  - **Hand check** — runs the local offline MediaPipe `HandLandmarker` model to place the heart only when two hands meet across the center seam (with optional landmark debug overlay).
  - **Off** — disables the heart sticker.
- **Custom Heart Video**: Load a local `.mp4` or `.webm` heart animation; corners are automatically chroma-keyed just like the original booth.
- **Song Captions**: Edit or reset the four pose lyric captions shown during the shoot.

---

## Known Limitations

1. **Cross-City Live Links Without Hosting**: Live `?b=<id>` URLs across two separate cities require deploying to Vercel (with Vercel Blob connected) or hosting `server.mjs` behind HTTPS. Without a shared server, use **`.otherhalf.json` file export/import** or run `server.mjs` across two devices on the same local Wi-Fi network.
2. **Mobile Webcam Over Plain HTTP LAN**: Mobile Chrome/Safari restrict `getUserMedia` on non-HTTPS `http://192.168.x.x` origins (while permitting it on `http://localhost` and HTTPS Vercel URLs). When a friend joins from a phone over plain HTTP LAN, they can use **Upload Photos** or **Sample Pose**, or use the HTTPS Vercel deployment.
3. **Original `heart.mp4` Video Asset**: The external `heart.mp4` video referenced by the original page was not present in the inspected workspace. The app defaults cleanly to the built-in 3D CSS folding SVG paper heart (with zero 404 errors) and supports loading any local video file via **Options**.
