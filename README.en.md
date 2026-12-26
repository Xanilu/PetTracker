<p align="center"><img src="assets/logo-256.png" width="120" alt="PetTracker logo"></p>
<h1 align="center">PetTracker</h1>
<p align="center"><b>Your game tracker for Adopt Me</b> – sessions, inventory, eggs &amp; events<br><a href="https://github.com/Xanilu/PetTracker/releases/latest">⬇ Download</a> · <a href="README.md">Deutsch</a></p>

A personal game tracker for **Adopt Me** (and any game with money, pets and events): track sessions and earnings, manage your
inventory, calculate eggs & boxes and max out events – as a small desktop program, no account or cloud storage. Your data stays with you.

![Overview](docs/screenshots/uebersicht.png)

## Features
* **Setup & profiles** – name, avatar, language (English/Deutsch) and goals on first start; several profiles, optional PIN.
* **Sessions & money** – start a session, log purchases and checkpoints with one click, purchases are subtracted from the profit automatically; chart per session, daily rate, per-hour stats, best time of day. The Windows app also offers optional local OCR with a live preview for a selected Bucks or Gingerbread screen area.
* **Inventory** – pets (normal/neon/mega, rarity, growth age, fly/ride), eggs, potions, toys…; hatch eggs; **neon & mega helper** (4 → 1).
* **Eggs & boxes** – define price and drop chances; see how many you need on average or with e.g. 90 % certainty, with a probability curve.
* **Multi-event planner** – manage and archive several events in parallel, with separate currency, balance, goals, purchases and progress per event. Includes countdowns, expiry warnings, shopping suggestions, checklists and minigame earnings per minute.
* **Event presets** – load and update official presets from the repository. Updates add new pets while preserving profile goals, purchases and progress. Import/export custom events as JSON.
* **Pip, your assistant** – tutorial, tips, comments on your sessions and bad jokes (can be muted).
* **Auto-updates** – the app checks GitHub releases, asks you, replaces itself and keeps your data.

## Download (Windows)
1. Open the [**Releases**](https://github.com/Xanilu/PetTracker/releases/latest) and download **`PetTracker-windows-amd64.exe`**.
2. Put it in its own folder and double-click it. If Windows SmartScreen warns you (the program is unsigned) choose **More info → Run anyway**.

On Windows, PetTracker opens in its own window using Microsoft Edge WebView2 (no browser tab). The WebView2 Runtime must be installed; if the window cannot be created, PetTracker reports the error instead of opening an external browser.
Use **Mini HUD** to switch to a compact, draggable, borderless, always-on-top window. Optional Bucks or Gingerbread OCR reads only a locally selected screen area and shows a live preview; it does not access Roblox memory and no compatibility with Roblox rules is guaranteed.
Linux/macOS builds are in the releases too (they open the app in your browser).

## Your data
Stored in `PetTracker-Daten.json` (Windows: `%APPDATA%\PetTracker`). A backup is created on every start. Profile and session data stays local. The app fetches public GitHub files for official event presets and updates; selected catalog images are downloaded from Fandom and stored in `%APPDATA%\PetTracker\cache`.

## Build
```bash
go run .
go build -ldflags "-s -w -H=windowsgui" .
node tests/logic.test.js && go test ./...
```

## Publish a release
`git tag v1.4.0 && git push origin v1.4.0` – the workflow builds all platforms, creates checksums and a GitHub release. Installed apps then offer the update.

Official event presets are stored in [`events/`](events/). Update `events/index.json` when adding or changing a preset; increment the preset's `version` when updating an existing event. Users can sync presets from the Events page without installing a new app release.

MIT licensed. Fan project, not affiliated with Adopt Me or Uplift Games.
