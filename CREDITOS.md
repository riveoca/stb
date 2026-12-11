# Créditos

## Arte provisional

Los sprites de `src/assets/figs/` y el fondo `src/assets/backdrops/meadow.png` vienen de
**Taskbar Legion** (https://github.com/Nyhz/taskbar-legion) y se usan provisionalmente, para uso personal y no
comercial, bajo la PolyForm Noncommercial License 1.0.0
(https://polyformproject.org/licenses/noncommercial/1.0.0).

Required Notice: Copyright © 2026 Daniel Calvo — Taskbar Legion

Se sustituirán por arte propio (docs/DISENO.md §9).

## Inspiración y base

STB está inspirado en **TBH: Task Bar Hero**, y toma como base y referencia **Taskbar Legion**
(https://github.com/Nyhz/taskbar-legion), de Daniel Calvo. El código de STB está reescrito desde cero.

## Héroes

- El paladín (`hero_shield`) y el cazador (`hero_cazador`, el aspecto de las dagas) están dibujados y animados con
  **PixelLab** (https://www.pixellab.ai) e importados con `tools/pixel/pixellab_import.py`. El cazador parte de un
  diseño hecho con IA de imagen (`tools/pixel/ref/chatgpt/`).
- Los otros (`hero_sword`, `hero_rapier`, `hero_mace` y el encapuchado `hero_daggers`, que queda guardado) salen de un
  pack de personajes hecho con IA de imagen (`tools/pixel/ref/pack/`) y se animan por piezas con
  `tools/pixel/pack_heroes.py`.

## Arte propio de STB

Dibujado para STB con `tools/pixel/` (docs/ARTE.md): los vecinos (`npc_innkeeper`,
`npc_guard`, `npc_child`, `npc_farmer`), los objetos de los eventos (fogata, cartel, tienda, altar, puerta, portal) y
los iconos de la interfaz (`i_*`, `ui_bar`). Siguen prestados: los monstruos, los demás personajes y los escenarios.
