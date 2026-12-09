# Arte: cómo está hecho y cómo dibujar más

Estudio del arte del juego (sprites y fondos de taskbar-legion) y las reglas que siguen los dibujos nuevos de STB.
Herramienta: `tools/pixel/kit.py` (dibujar en código con estas reglas) y `tools/pixel/props.py` (los objetos de los
eventos). Regenerar: `python3 tools/pixel/props.py [vista.png]`.

## Lo que se midió

- **Una sola paleta, 97 colores** (`tools/pixel/palette.json`). Los 41 sprites y los 10 fondos usan solo esos colores;
  84 aparecen en 5 sprites o más. Nada fuera de ella.
- **Píxel duro:** transparencia 0 o 255, sin suavizado ni degradados.
- **Contorno de 1 px** alrededor de la silueta, casi negro pero con color: `#1e1520` (cálido: madera, tela, piel) y
  `#0b0d17` (frío: metal, piedra, esquinas más oscuras). Nunca negro puro.
- **Materiales en escalas de 5–7 tonos** (el cofre: `#4d3030 → #6b4535 → #8c5e3e → #ae7b4c → #cb9a63`). Escalas en
  `kit.RAMP`: madera, acero, piedra, rojo, oro, hoja, magia, agua, fuego, lona, piel, noche.
- **Luz desde arriba a la izquierda:** las caras de arriba un tono más claro (la tapa del cofre más clara que el
  frente), brillo de 1 px en el borde superior izquierdo, el lado derecho y la base un tono más oscuros, y la fila
  que toca el suelo la más oscura.
- **Pocos colores por sprite:** 13–36. Detalle con líneas de 1 px de un tono más oscuro (tablas, juntas, costuras).
- **Tamaños:** personajes ~25–30 × 40 px dentro de un cuadro de 96 × 70, pies en la fila 64; objetos ~25 × 21 en
  32 × 32; fondos 600 × 160 en 7 capas con el camino en la fila 123.
- **Animación:** hojas con una fila por animación (`idle`, `run`, `attack`, `hurt`, `death`), 5–14 cuadros, tiempos
  por cuadro (70–170 ms). El fuego y la luz van sin contorno.

## Qué dibuja bien el kit y qué no

- Bien: objetos y escenario pequeños (fogata, carteles, tiendas, altares, puertas, portales, cofres, barriles…),
  variantes de color de los sprites existentes y animaciones sencillas (parpadeo, brillo, giro).
- Personajes de pueblo (`tools/pixel/npcs.py`: posadera, guardia, niña, campesino) dibujados **a mano píxel a
  píxel** como cuadrículas de texto (`tools/pixel/grid.py`, una letra por color de la paleta): vista 3/4, siluetas
  irregulares (capa, saco, falda), capas de ropa con detalles de 1 px. Las animaciones salen moviendo trozos de la
  cuadrícula (respirar, levantar la jarra, señalar). Con formas geométricas quedaban rígidos y cuadrados.
- Héroes (`tools/pixel/from_reference.py`): sacados de la **hoja de referencia** del jugador
  (`tools/pixel/ref/clases.png`, clases chibi, ~19 poses por fila). Cada pose se recorta (el fondo es liso: lo que
  difiere de su propio desenfoque, rellenado; se pela el halo y se quitan motas), se reduce a ~42 px (la vista
  compacta enseña 45 filas sobre el suelo), se pasa a la paleta (color más cercano en Lab) y se contornea. Reposo y
  carrera salen de la pose de frente; el ataque, de las poses de ataque de la propia clase (con sus efectos),
  giradas para golpear a la derecha. Dibujarlos a mano con piezas quedó feo: la referencia manda.
- Pendiente: monstruos y escenarios propios; para esos, mejor packs CC0 o PixelLab (gratis)
  y pasarlos por las reglas de arriba (paleta, contorno) con el kit (`kit.check` dice qué se sale de la paleta).
