# STB

**Español** · [English](README.en.md)

[![Versión](https://img.shields.io/github/v/release/riveoca/stb?label=versión)](https://github.com/riveoca/stb/releases)
[![CI](https://github.com/riveoca/stb/actions/workflows/ci.yml/badge.svg)](https://github.com/riveoca/stb/actions/workflows/ci.yml)
![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![PixiJS](https://img.shields.io/badge/PixiJS-8-E72264)
![Linux](https://img.shields.io/badge/Linux-GNOME-FCC624?logo=linux&logoColor=black)
[![Licencia: PolyForm Noncommercial](https://img.shields.io/badge/Licencia-PolyForm%20Noncommercial-blue.svg)](LICENSE)

Juego idle de rol que vive en la **barra de tareas**. Un grupo de aventureros sube, piso a piso, una torre
flotante de 100 pisos mientras tú trabajas: pelean solos, y cuando hay que decidir algo te lo preguntan.

![El grupo luchando en la pradera del piso 1](docs/img/combate.png)

## Inspiración y base

- Inspirado en **TBH: Task Bar Hero**, el juego
  de aventuras que se juega en la barra de tareas.
- Construido tomando como base y referencia **[Taskbar Legion](https://github.com/Nyhz/taskbar-legion)**
  (Daniel Calvo): de ahí salen la idea de la ventana superpuesta y parte del arte provisional. El código de STB
  está reescrito desde cero. Detalles en [CREDITOS.md](CREDITOS.md).

## Características

- **En la barra de tareas:** una franja transparente en la fila del dock de Ubuntu (vista mínima) o una tira más
  grande encima del dock (vista completa). Solo recibe clics lo que está dibujado; el resto pasa al escritorio.
- **Dos modos:**
  - **Farmeo (pasivo):** el grupo recorre los pisos ya abiertos, sin eventos, y junta oro y materiales.
  - **Activo (la subida):** el grupo avanza por la torre; salen encuentros y decisiones en la propia barra.
- **Muerte permanente** para todo el grupo, con un **riesgo** calculado por nivel, equipo, vida y composición.
  Si cae tu personaje, la partida empieza de cero y solo queda el **Monumento** de los caídos.
- **Héroes animados** (espadachín, paladín, ninja, asesino, sacerdotisa), cada uno con su propio ataque.
- **Pisos con biomas:** ciudad, pradera, bosque, humedal, desierto, nieve, cueva, ruinas y vacío, con monstruos
  propios y día y noche.
- **Partida guardada** sola mientras juegas.

## Instalación

Descarga el instalador de la última versión en [Releases](https://github.com/riveoca/stb/releases).

**Linux (Ubuntu, Debian y derivadas):**

```bash
sudo apt install ./STB_1.22.0_amd64.deb
```

Probado en Ubuntu 24.04 con GNOME. Por ahora solo hay versión para Linux.

## Requisitos para desarrollar

- Linux con GNOME (probado en Ubuntu 24.04). La ventana superpuesta usa X11/XWayland.
- [Node.js](https://nodejs.org) 22 y [Rust](https://rustup.rs) estable.
- Dependencias de Tauri en Linux:

  ```bash
  sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libxdo-dev libayatana-appindicator3-dev
  ```

## Uso

```bash
npm install
npm run tauri:dev     # el juego en la barra de tareas
npm run dev           # solo la interfaz, en el navegador
npm test              # pruebas
npm run typecheck     # tipos
npm run tauri:build   # instalador
```

El icono de la bandeja cambia entre la vista mínima y la completa; también desde el menú ☰ del propio juego.

**Ocultar el juego al momento** (antes de compartir pantalla, por ejemplo): **Ctrl+Alt+H** lo oculta y lo vuelve a
mostrar; el juego sigue corriendo mientras tanto. En GNOME el atajo se registra una vez con:

```bash
scripts/atajo-gnome.sh
```

Acepta otra combinación (`scripts/atajo-gnome.sh '<Super>o'`) y `--quitar` para borrarlo. También está en la bandeja
(«Mostrar / ocultar»). Linux no permite que una ventana salga en negro en las capturas como en Windows o macOS.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `src/sim/` | La simulación: combate, encuentros, decisiones, riesgo (sin interfaz, con pruebas) |
| `src/game/` | La sesión de juego, el guardado y la tira animada (Pixi) |
| `src/ui/`, `src/App.tsx` | La interfaz (React) |
| `src/platform/` | La ventana superpuesta: posición, zona de clics, vista mínima o completa |
| `src-tauri/` | La aplicación de escritorio (Rust): dock, bandeja, forma de la ventana |
| `tools/pixel/` | Los scripts de arte: importar sprites, paleta, variantes de color |
| `docs/` | Diseño del juego ([DISENO.md](docs/DISENO.md)), guía de arte ([ARTE.md](docs/ARTE.md)) y personaje por capas ([SPRITES.md](docs/SPRITES.md)) |

## Arte

Los personajes se diseñan con IA de imagen y se animan con [PixelLab](https://www.pixellab.ai); los scripts de
`tools/pixel/` los llevan al tamaño, la paleta y el formato del juego. Todo el proceso, con los prompts y las
reglas para que el grupo sea coherente, está en [docs/ARTE.md](docs/ARTE.md).

## Versiones

[Versionado Semántico](https://semver.org/lang/es/) y [commits convencionales](https://www.conventionalcommits.org/es/v1.0.0/).

| Cambio | Commit | Versión |
|---|---|---|
| Función o sistema nuevo (una mecánica, un panel) | `feat: …` | MENOR (`1.18.1` → `1.19.0`) |
| **Contenido nuevo** dentro de lo que ya existe (personajes, materiales, variantes, monstruos, eventos) | `feat(contenido): …` | PARCHE (`1.18.1` → `1.18.2`) |
| Arreglo | `fix: …` | PARCHE |
| Cambio que rompe lo anterior (p. ej. partidas guardadas que ya no cargan) | `feat!: …` | MAYOR |

Añadir contenido no es una actualización grande: sube el parche. La regla rige desde la v1.18.1; las versiones
anteriores no se renumeran.

Los cambios de cada versión están en el [CHANGELOG](CHANGELOG.md). Para publicar una versión:

```bash
scripts/release.sh X.Y.Z
git push --follow-tags
```

El script cambia la versión en todos los archivos, cierra el CHANGELOG, hace el commit y la etiqueta; al subirla,
GitHub Actions compila el `.deb` y crea la Release.

## Licencia

[PolyForm Noncommercial 1.0.0](LICENSE): uso personal y no comercial. Parte del arte provisional viene de
Taskbar Legion bajo la misma licencia (ver [CREDITOS.md](CREDITOS.md)).
