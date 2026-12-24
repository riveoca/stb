# STB

[Español](README.md) · **English**

[![Version](https://img.shields.io/github/v/release/riveoca/stb?label=version)](https://github.com/riveoca/stb/releases)
[![CI](https://github.com/riveoca/stb/actions/workflows/ci.yml/badge.svg)](https://github.com/riveoca/stb/actions/workflows/ci.yml)
![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![PixiJS](https://img.shields.io/badge/PixiJS-8-E72264)
![Linux](https://img.shields.io/badge/Linux-GNOME-FCC624?logo=linux&logoColor=black)
[![License: PolyForm Noncommercial](https://img.shields.io/badge/License-PolyForm%20Noncommercial-blue.svg)](LICENSE)

An idle RPG that lives in your **taskbar**. A party of adventurers climbs a floating 100-floor tower, one floor at a
time, while you work: they fight on their own, and ask you when there is something to decide.

![The party fighting in the floor 1 meadow](docs/img/combate.png)

## Inspiration and base

- Inspired by **TBH: Task Bar Hero**, the adventure game you play in the taskbar.
- Built using **[Taskbar Legion](https://github.com/Nyhz/taskbar-legion)** (Daniel Calvo) as its base and reference:
  the overlay-window idea and some placeholder art come from it. STB's code is rewritten from scratch. Details in
  [CREDITOS.md](CREDITOS.md).

## Features

- **In the taskbar:** a transparent band in the Ubuntu dock's row (compact view) or a bigger strip above the dock
  (full view). Only what is drawn takes clicks; everything else goes through to the desktop.
- **Two modes:**
  - **Farming (passive):** the party roams the floors already opened, with no events, gathering gold and materials.
  - **Active (the climb):** the party pushes up the tower; encounters and decisions show up right in the bar.
- **Permadeath** for the whole party, with a **risk** score from level, gear, health and composition. If your own
  character falls, the run starts over and only the **Monument** of the fallen remains.
- **Animated heroes** (swordsman, paladin, ninja, assassin, priestess), each with an attack of its own.
- **Floors with biomes:** town, meadow, forest, wetland, desert, snow, cave, ruins and void, with their own
  monsters and day and night.
- **Saves** on its own while you play.

## Installation

Download the installer for the latest version from [Releases](https://github.com/riveoca/stb/releases).

**Linux (Ubuntu, Debian and derivatives):**

```bash
sudo apt install ./STB_1.22.0_amd64.deb
```

Tested on Ubuntu 24.04 with GNOME. Linux only for now.

## Requirements for development

- Linux with GNOME (tested on Ubuntu 24.04). The overlay window uses X11/XWayland.
- [Node.js](https://nodejs.org) 22 and stable [Rust](https://rustup.rs).
- Tauri's Linux dependencies:

  ```bash
  sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libxdo-dev libayatana-appindicator3-dev
  ```

## Usage

```bash
npm install
npm run tauri:dev     # the game in the taskbar
npm run dev           # the interface only, in the browser
npm test              # tests
npm run typecheck     # types
npm run tauri:build   # installer
```

The tray icon switches between the compact and the full view; so does the game's own ☰ menu.

**Hide the game at once** (before sharing your screen, say): **Ctrl+Alt+H** hides it and brings it back; the game
keeps running meanwhile. On GNOME, register the shortcut once with:

```bash
scripts/atajo-gnome.sh
```

It takes another key combination (`scripts/atajo-gnome.sh '<Super>o'`) and `--quitar` to remove it. The tray has it
too («Mostrar / ocultar»). Linux does not let a window show up black in screenshots as Windows or macOS do.

## Layout

| Folder | What's in it |
|---|---|
| `src/sim/` | The simulation: combat, encounters, decisions, risk (no UI, with tests) |
| `src/game/` | The game session, saving and the animated strip (Pixi) |
| `src/ui/`, `src/App.tsx` | The interface (React) |
| `src/platform/` | The overlay window: placement, click region, compact or full view |
| `src-tauri/` | The desktop app (Rust): dock, tray, window shape |
| `tools/pixel/` | Art scripts: sprite import, palette, colour variants |
| `docs/` | Game design ([DISENO.md](docs/DISENO.md)), art guide ([ARTE.md](docs/ARTE.md)) and layered character ([SPRITES.md](docs/SPRITES.md)), in Spanish |

## Art

Characters are designed with an image AI and animated with [PixelLab](https://www.pixellab.ai); the scripts in
`tools/pixel/` bring them to the game's size, palette and format. The whole process, with the prompts and the rules
that keep the party consistent, is in [docs/ARTE.md](docs/ARTE.md).

## Versions

[Semantic Versioning](https://semver.org) and [conventional commits](https://www.conventionalcommits.org/en/v1.0.0/).

| Change | Commit | Version |
|---|---|---|
| New feature or system (a mechanic, a panel) | `feat: …` | MINOR (`1.18.1` → `1.19.0`) |
| **New content** within what already exists (characters, materials, variants, monsters, events) | `feat(contenido): …` | PATCH (`1.18.1` → `1.18.2`) |
| Bug fix | `fix: …` | PATCH |
| Breaking change (e.g. saves that no longer load) | `feat!: …` | MAJOR |

Adding content is not a big update: it bumps the patch. This rule applies from v1.18.1 on; earlier versions are not
renumbered.

Each version's changes are in the [CHANGELOG](CHANGELOG.md). To publish a version:

```bash
scripts/release.sh X.Y.Z
git push --follow-tags
```

The script sets the version in every file, closes the CHANGELOG, commits and tags; once the tag is pushed, GitHub
Actions builds the `.deb` and creates the Release.

## License

[PolyForm Noncommercial 1.0.0](LICENSE): personal, non-commercial use. Some placeholder art comes from Taskbar
Legion under the same license (see [CREDITOS.md](CREDITOS.md)).
