# El personaje por capas

Cómo se monta un personaje con piezas sueltas (cuerpo, pelo, ropa, calzado, casco y arma) y qué dibujos faltan. La
línea gráfica y las reglas de dibujo están en [ARTE.md](ARTE.md); aquí solo lo propio de las capas.

**Estado:** el sistema funciona, pero **todas las capas son provisionales**: las dibuja un script
(`tools/pixel/layers.py`) para fijar la coreografía y poder probar. El juego pone «provisional» bajo el personaje en la
pantalla de creación mientras alguna de sus capas lo sea.

![Creación y juego](img/capas_creacion.png)

## Cómo funciona

- Cada capa es una hoja PNG con **todas las animaciones**. Todas comparten línea de tiempo y medidas
  (`src/assets/figs/layers/doll.json`), así que cualquier combinación encaja en cualquier cuadro.
- El juego las apila en una sola hoja (`src/game/doll.ts`) y la usa como la de cualquier otro héroe: en la tira, en
  los retratos y en la creación.
- Lo que se puede elegir está en `src/data/doll.ts`. El **cuerpo** sale del sexo y la **capa del arma**, del arma.
- La elección se guarda en la partida (`doll` en el aventurero). Quien no la tiene (partidas anteriores, compañeros,
  únicos) se dibuja con su hoja entera de siempre. Si una pieza deja de existir, se usa la primera de su clase.

**De atrás hacia delante:** arma de la otra mano → pelo de detrás → cuerpo → ropa → calzado → pelo → casco → arma.
La capucha tapa todo el pelo; el yelmo, solo el de la cabeza (la melena y la coleta siguen cayendo por detrás).

## La hoja

864 × 350 px: celdas de 96 × 70, una fila por animación, 9 columnas. La raíz está en x = 40 y el suelo en la fila 64.

| Fila | Animación | Cuadros | Tiempos (ms) |
|---|---|---|---|
| 0 | `idle` | 6 | 170 cada uno, en bucle |
| 1 | `run` | 8 | 70 cada uno, en bucle |
| 2 | `attack` | 9 | 110, 80, 70, 40, 50, 60, 80, 90, 120 |
| 3 | `hurt` | 7 | 50, 60, 70, 70, 80, 80, 90 |
| 4 | `death` | 9 | 80 × 8 y 700 el último |

Son 39 cuadros por hoja. **Una sola coreografía para todas las armas:** la mano hace el mismo recorrido con la espada
que con la maza; cada arma solo cambia su ángulo. Con un ataque por arma habría que dibujar cuerpo, ropa, pelo y calzado
cinco veces.

La guía para dibujar encima es `tools/pixel/ref/plantillas/guia_capas.png` (al doble de tamaño): los dos cuerpos,
cuadro a cuadro, con la cabeza (azul), las manos (oro la de delante, marrón la de detrás) y los pies (rojo) marcados.

## Poner un dibujo definitivo

1. Guardar la hoja en `src/assets/figs/layers/` **con el mismo nombre** que la provisional. No hay que tocar código: la
   definitiva manda sobre la de `provisional/`.
2. Si es un arma y ha de cambiar con sus materiales, su máscara (rojo la hoja, verde la empuñadura) va en
   `src/assets/figs/layers/masks/`, también con el mismo nombre. Sin máscara, el arma se queda como está dibujada.
3. `python3 tools/pixel/layers.py --check` comprueba tamaño, píxel duro, paleta, márgenes y pies en el suelo.

- **Si cambia la coreografía**, cambia para todas: hay que rehacer la línea de tiempo en `layers.py` y todas las hojas.
  Conviene cerrar primero los dos cuerpos y dibujar lo demás encima.
- La ropa busca primero la hoja de su sexo (`clothes_tunica_mujer`) y, si no la hay, una común (`clothes_tunica`).
  Una común definitiva también gana a las provisionales por sexo.
- El pelo se dibuja en **un solo color**: el juego lo repinta entero en el elegido, salvo los contornos `#1c1830` y
  `#0b0d17`. No debe llevar adornos de otro color, porque se repintarían también.

## Sprites que faltan

Las 24 hojas de abajo existen solo como provisionales. Van por orden: sin los cuerpos no se puede empezar lo demás.

| Orden | Capa | Hojas que faltan | Cuántas |
|---|---|---|---|
| 1 | Cuerpo base | `body_hombre`, `body_mujer` | 2 |
| 2 | Pelo | `hair_corto` · `hair_melena`, `hair_melena_back` · `hair_coleta`, `hair_coleta_back` | 5 |
| 3 | Ropa | `clothes_tunica_`, `clothes_abrigo_`, `clothes_coraza_`, cada una en `hombre` y `mujer` | 6 |
| 4 | Calzado | `boots_botas`, `boots_grebas` | 2 |
| 5 | Armas | `weapon_sword` · `weapon_rapier` · `weapon_mace` · `weapon_shield`, `weapon_shield_back` (la espada) · `weapon_daggers`, `weapon_daggers_back` | 7 |
| 6 | Casco | `helmet_capucha`, `helmet_yelmo` | 2 |

De las armas faltan además las máscaras definitivas de todo menos el escudo (`weapon_shield`), que no lleva.

**Para el primer personaje completo** bastan 5 hojas: un cuerpo, un pelo corto, una ropa, unas botas y una espada.

![Las provisionales en todas las animaciones](img/capas_animaciones.png)
