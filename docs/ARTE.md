# Arte de STB

Todo lo del arte del juego en un sitio: las reglas que sigue cada dibujo, los scripts que lo producen y cómo pedir
personajes nuevos a ChatGPT y PixelLab para que encajen con el grupo.

0. [La línea gráfica](#0-la-línea-gráfica)
1. [Las reglas](#1-las-reglas)
2. [Los scripts](#2-los-scripts)
3. [Las referencias](#3-las-referencias)
4. [Personajes nuevos](#4-personajes-nuevos)

## 0. La línea gráfica

La norma de todo el arte del juego: personajes, monstruos, escenarios, objetos, interfaz y efectos. Sale de los dos
personajes que mejor quedaron, **el cazador** (Sung Jin-Woo, `hero_cazador`) y **la santa** (la sacerdotisa,
`hero_mace`). La hoja `tools/pixel/ref/estilo/linea_grafica.png` los muestra: a la izquierda los dibujos de
referencia, a la derecha cómo quedan en el juego. Esa hoja se adjunta en cada encargo.

![Línea gráfica](../tools/pixel/ref/estilo/linea_grafica.png)

### El concepto

**Fantasía oscura con alma de anime.** Héroes chibi de silueta clara y mirada decidida, en un mundo de noche azul
donde lo que importa brilla: el oro sagrado, el filo del acero, la sangre, la magia. Cada figura es **oscura de
base** y lleva **un acento que se ve desde lejos**: los ojos azules y la hoja roja del cazador, el pelo y el báculo
de oro de la santa. Seria sin ser gris; épica sin ser recargada.

### Medidas que se cumplen siempre (sacadas de los dos)

| Qué | Norma |
|---|---|
| Vista | perfil de verdad mirando a la derecha: un solo ojo, la nariz de lado |
| Proporción | chibi: cabeza de algo más de un tercio de la altura (unas 2,7 cabezas), cuerpo corto |
| Tamaño | figura de ~60 px en un lienzo de 64 al pedirla; en el juego, ~45 px en celdas de 96×70 |
| Píxel | grueso y nítido, sin difuminar ni suavizar; poco detalle fino, formas claras |
| Contorno | 1 px **`#1c1830`** en todo el borde exterior; líneas interiores en `#0b0d17` |
| Sombras | azul-violeta muy oscuras (`#0b0d17`, `#151a2b`, `#212a40`, `#2a1f3d`): nunca negro puro ni gris neutro |
| Luz | desde arriba a la izquierda; 3-4 tonos por material por bloques; brillos sueltos casi blancos (`#e6e6e8`) |
| Color | uno dominante + el metal + un acento; saturado pero no fluorescente. Paleta del juego: `tools/pixel/palette.json` |
| Materiales | acero gris azulado con brillo blanco; oro cálido (`#7d4526` → `#fff4c6`); cuero marrón; tela con pliegues grandes |
| Piel y cara | piel clara y cálida (`#f2c7a2`); ojos grandes de anime con brillo; pelo en mechones grandes y en punta |
| Pose | cada personaje la suya, según cómo es (la inclinada del cazador es suya, no una regla) |
| Prohibido | efectos pegados al dibujo (estelas, auras, chispas), sombra en el suelo, fondo, texto |

### Más allá de los personajes

- **Monstruos:** la misma técnica (contorno, sombras azul-violeta, luz arriba a la izquierda, píxel grueso). Silueta
  que se lee al instante y amenaza; un acento brillante (ojos, núcleo, veneno). El tamaño cuenta su peligro: los
  pequeños más pequeños que un héroe, los jefes el doble o más.
- **Escenarios:** la misma paleta, pero que **no compitan con las figuras**: el fondo más frío, más apagado y con
  menos contraste; el primer plano más oscuro. Contorno solo en lo cercano. Luz arriba a la izquierda; la noche,
  todo hacia el azul. Que cada bioma tenga su color dominante y un detalle que brille (ventanas, cristales, lava).
- **Objetos e iconos:** 16×16, contorno de 1 px `#0b0d17`, 2-3 tonos y un brillo, con las mismas rampas de material
  (`src/data/materials.ts`) para que un arma de plata se vea de plata en el icono y en la mano.
- **Interfaz:** placas azul noche (`#151a2b`, `#1c1830`) con borde y títulos en oro (`#ebb94f`, `#f8dc84`); texto
  claro (`#e6e6e8`); letras de píxel (Jersey 10 para el texto, Jacquard 12 gótica para los títulos). Sin
  degradados suaves ni sombras borrosas.
- **Efectos:** pocos fotogramas y píxel duro, en los colores de acento: oro sagrado, azul-violeta de sombra, rojo
  sangre, verde veneno. Nada de desenfoques ni brillos difusos; van aparte del dibujo, nunca pegados.

### El prompt de la línea gráfica

Para pegar en cualquier encargo (ChatGPT o PixelLab), adjuntando `linea_grafica.png` y, si es un personaje,
cambiando lo de la primera línea:

```
[QUÉ ES: un personaje / un monstruo / un escenario / un objeto / un icono…, y cómo es]

Línea gráfica de STB (la de la imagen adjunta: el cazador de negro y la santa de oro): fantasía oscura con alma de
anime, pixel art de píxel grueso y nítido, sin difuminar. Base oscura con un acento que se vea desde lejos.
- Personajes y monstruos: de perfil de verdad mirando a la derecha (un solo ojo), proporciones chibi con cabeza de
  algo más de un tercio de la altura (unas 2,7 cabezas), del tamaño de un sprite de unos 64 px ampliado, con una pose
  propia según su carácter.
- Contorno oscuro de 1 píxel azul noche (#1c1830) alrededor de todo; sombras azul-violeta muy oscuras, nunca negro
  puro ni gris; luz desde arriba a la izquierda; 3-4 tonos por material por bloques y brillos sueltos casi blancos.
- Un color dominante, el metal y un acento; saturado pero no fluorescente. Acero gris azulado con brillo blanco, oro
  cálido, piel clara y cálida, ojos grandes de anime, pelo en mechones grandes.
- Escenarios: misma paleta pero más fríos y apagados que las figuras, primer plano más oscuro, luz arriba a la
  izquierda.
Fondo magenta liso (#FF00FF) sin degradado (salvo si es un escenario). Sin sombra en el suelo, sin brillos ni halos,
sin partículas, sin efectos, sin texto. Una sola figura, entera, sin salirse de la imagen.
```

## 1. Las reglas

Medidas sobre el arte original (sprites y fondos de taskbar-legion); los dibujos nuevos las cumplen.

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

## 2. Los scripts

Todo en `tools/pixel/`, con Python 3 y Pillow. Cada script escribe directamente en `src/assets/` y acepta una ruta
para guardar una vista previa ampliada (`python3 tools/pixel/props.py vista.png`).

| Script | Qué hace |
|---|---|
| `sheet.py` | Lo común a las hojas de personajes: la celda de 96 × 70 (pies en la fila 64), la paleta en Lab, `pixelate` (reducir, pasar a la paleta, limpiar y contornear) y el destello del golpe |
| `kit.py` | Dibujar en código con las reglas: escalas de color (`RAMP`), contornos, `check` (dice qué se sale de la paleta) |
| `grid.py` | Dibujar a mano como cuadrículas de texto, una letra por color de la paleta |
| `pixellab_import.py` | Los héroes de PixelLab a hojas del juego: misma altura en todas las animaciones, pies fijos, sin efectos. `--lineup` compara el grupo (`ref/estilo/grupo.png`) |
| `pack_heroes.py` | Los héroes del pack de ChatGPT animados como marionetas (brazo, piernas, cuerpo), con un ataque por clase y sus efectos, y la máscara de partes del arma (hoja y empuñadura) que usa el juego para pintarla en sus materiales (`figs/masks/`). Salta los que ya vienen de PixelLab |
| `recolor.py` | Variantes de color de un héroe (pelo y armadura), sin gastar generaciones |
| `variants.py` | Las variantes de los héroes genéricos para el juego: una hoja por variante, a partir de la hoja ya montada (`LOOKS` en `src/data/heroes.ts`) |
| `npcs.py` | Los vecinos del pueblo, dibujados píxel a píxel con `grid.py` |
| `layers.py` | Las capas provisionales del personaje por piezas, su guía para dibujar encima (`--guide`) y la comprobación de las definitivas (`--check`). Ver [SPRITES.md](SPRITES.md) |
| `props.py` | Los objetos de los eventos (fogata, cartel, tienda, altar, puerta, portal…) con el kit |
| `icons.py` | Los iconos de la interfaz (16 × 16) y la placa de la barra |
| `../make_icon.py` | El icono de la aplicación |

En `tools/pixel/archivo/` quedan los primeros intentos de héroes (sacados de la hoja de clases, o dibujados por
piezas). Ya no se usan; se guardan como referencia.

**Qué sale bien con código y qué no.** Con el kit salen bien los objetos y el escenario pequeños, las variantes de
color y las animaciones sencillas (parpadeo, brillo, giro). Los vecinos quedaron bien a mano en cuadrícula (vista 3/4,
siluetas irregulares, detalles de 1 px); con formas geométricas quedaban rígidos. Los héroes dibujados por piezas
quedaron feos: los personajes se diseñan con IA de imagen y se animan con PixelLab (sección 4).

## 3. Las referencias

`tools/pixel/ref/`, lo que usan los scripts y las guías:

| Carpeta | Qué hay |
|---|---|
| `estilo/` | El **ancla de estilo** (`ancla_estilo.png`, el paladín v3) y la comparación del grupo (`grupo.png`) |
| `plantillas/` | Las plantillas en magenta para ChatGPT (un personaje, ocho poses) |
| `pack/` | El pack de héroes que hizo ChatGPT, fuente de `pack_heroes.py` |
| `chatgpt/` | Referencias de ChatGPT para personajes nuevos (`<clase>_ref`, `<clase>_sprite`) |
| `pixellab/` | Lo descargado de PixelLab, un personaje por carpeta y una subcarpeta por versión (`paladin/v3`) |
| `archivo/` | Lo que ya no se usa: la hoja de clases original, los héroes que salían de ella y el paladín marioneta |

## 4. Personajes nuevos

**El camino elegido:** ChatGPT hace el diseño de referencia (ver «Referencia con ChatGPT para PixelLab»), PixelLab
lo dibuja de perfil y lo anima, y `pixellab_import.py` lo mete en el juego. Antes de pedir nada, lee «Coherencia del
grupo». Si el personaje sale de una imagen cualquiera (un dibujo, otro juego), mira «De una imagen cualquiera a un
personaje del grupo». El método de plantillas con ChatGPT (pasos 1 a 3) queda como alternativa sin PixelLab.

El pack actual (tools/pixel/ref/pack/) lo hizo ChatGPT. Esa conversación deja claro qué hace bien y qué no:

- **Bien:** el diseño. Personajes chibi con armadura, pelo, armas y sombreado detallados, sobre todo cuando le das
  una imagen de referencia.
- **Mal:** las animaciones. Cuando se le pidieron ciclos de caminar o atacar, devolvió una lámina de poses sueltas
  sin cuadrícula uniforme, cada una de un tamaño, y propuso ZIPs y JSON que no correspondían con las imágenes. Al
  pedirle las 13 clases de golpe, además, los diseños se alejaron de la referencia.

Así que el método se apoya en lo que hace bien: **solo le pedimos dibujos**, uno por personaje, de perfil y en una
**plantilla con la cuadrícula ya hecha**. Los fotogramas intermedios, los tiempos, los efectos, la paleta y el JSON los
hago yo con el código (tools/pixel/).

### Las plantillas

Están en `tools/pixel/ref/plantillas/`. Se adjuntan tal cual en ChatGPT.

- `plantilla_diseno.png` (1024×1024): un solo personaje. Fondo magenta, línea del suelo (donde van las suelas),
  línea discontinua arriba (hasta donde llega la cabeza) y una vertical (el centro del cuerpo).
- `plantilla_poses.png` (1536×1024): 8 casillas numeradas con las mismas guías, una pose por casilla.

El fondo magenta liso es a propósito: ChatGPT no siempre da transparencia de verdad, y un color plano que ningún
personaje usa se recorta limpio.

### Paso 1: el personaje de perfil

Adjunta **el PNG del personaje** (por ejemplo `tools/pixel/ref/pack/paladin.png`) y `plantilla_diseno.png`.

```
Usa la primera imagen como referencia del personaje: mismo diseño, mismos colores, misma ropa, mismo arma,
mismo pelo y mismas proporciones chibi (cabeza grande, aprox. un tercio de la altura).

Dibújalo sobre la segunda imagen, que es una plantilla:
- Vista de perfil, como en un juego de plataformas 2D, mirando hacia la DERECHA, con el pecho un poco girado
  hacia la cámara.
- Las suelas apoyadas exactamente sobre la línea horizontal oscura de abajo.
- La parte de arriba de la cabeza tocando la línea discontinua superior.
- El centro del cuerpo sobre la línea discontinua vertical.
- Pose neutra: de pie, rodillas un poco flexionadas, arma baja. Piernas bien visibles, separadas entre sí.
- El arma en la mano de delante (la más cercana a la cámara), separada del cuerpo, sin cruzar el pecho.

Estilo: pixel art nítido, píxeles cuadrados sin difuminar, contorno oscuro de 1 píxel alrededor de todo el
personaje, sombreado por bloques, pocos colores.

Mantén el fondo magenta liso tal como está en la plantilla. Sin sombra en el suelo, sin efectos, sin brillos,
sin partículas, sin texto. Un solo personaje. No cambies el tamaño de la imagen.
```

Si sale bien, guárdala; es la referencia de todo lo demás. Si algo falla, pide solo esa corrección ("las piernas
se tapan con la capa, acórtala a la rodilla") en vez de regenerar de cero.

### Paso 2: las poses clave

Adjunta **el resultado del paso 1** y `plantilla_poses.png`. Copia el bloque común y añade la lista de la clase.

```
La primera imagen es el personaje. La segunda es una plantilla de 8 casillas numeradas.
Dibuja el MISMO personaje en cada casilla, una pose por casilla, siguiendo la lista de abajo.

En todas las casillas:
- Mismo diseño, colores, arma y tamaño exacto que en la primera imagen. No lo hagas más grande ni más pequeño.
- De perfil, mirando a la DERECHA.
- Las suelas sobre la línea oscura de abajo de la casilla (salvo en el salto y en la caída). La cabeza a la
  altura de la línea discontinua superior cuando está de pie.
- Todo el personaje y su arma dentro de su casilla, sin tocar los bordes ni invadir otra casilla.
- Pixel art nítido, contorno oscuro de 1 píxel, sombreado por bloques.
- Fondo magenta liso. Sin sombra, sin efectos, sin estelas, sin brillos, sin texto. Conserva las líneas de la
  plantilla.

Poses:
1. Reposo: de pie, relajado, arma baja (igual que la primera imagen).
2. Correr A: la pierna de delante estirada hacia delante con el talón a punto de apoyar, la de atrás empujando,
   brazos en contra de las piernas.
3. Correr B: la pierna de atrás pasando por debajo del cuerpo, una rodilla alta, el cuerpo un poco más alto.
4. [preparación del ataque, de la lista de la clase]
5. [golpe, de la lista de la clase]
6. [final del golpe, de la lista de la clase]
7. Recibir daño: echado hacia atrás, ojos cerrados con fuerza, brazos abiertos, un pie levantado.
8. Derrotado: tumbado boca arriba en el suelo, cuerpo horizontal sobre la línea de abajo, arma caída a su lado.
```

Poses 4 a 6 por clase:

**Espadachín**
```
4. Espada levantada detrás de la cabeza con las dos manos, cuerpo inclinado hacia atrás, pie de delante adelantado.
5. Tajo hacia abajo: la espada baja por delante del cuerpo en diagonal, cuerpo inclinado hacia delante.
6. Corte ascendente: la espada sube por delante hasta arriba, paso largo hacia delante.
```

**Paladín**
```
4. Agazapado detrás del escudo, escudo delante del pecho, espada atrás y abajo, rodillas dobladas.
5. Embestida: el escudo empujado hacia delante con el brazo estirado, cuerpo lanzado hacia delante, pierna de atrás estirada.
6. Estocada corta de espada por el lado del escudo, escudo todavía delante.
```

**Ninja**
```
4. Agachado muy bajo, la espada recogida atrás y abajo, a punto de saltar.
5. Embestida: cuerpo casi horizontal lanzado hacia delante, la espada barriendo en horizontal por delante.
6. Aterrizando agachado, la espada extendida hacia delante.
```

**Asesino**
```
4. Las dos dagas recogidas junto al pecho, cuerpo encogido y echado atrás.
5. Puñalada alta: la daga de delante clavándose hacia delante a la altura del pecho, brazo estirado.
6. Puñalada baja: la daga de atrás clavándose hacia delante a la altura de la cintura.
```

**Sacerdotisa**
```
4. El báculo levantado por encima de la cabeza con las dos manos, mirando hacia arriba.
5. El báculo apuntando hacia delante, al enemigo, con el brazo estirado y el cuerpo inclinado hacia delante.
6. El báculo vertical delante del cuerpo, la otra mano abierta hacia delante (bendición).
```

Para otra clase, describe igual sus tres momentos: preparación (hacia atrás o hacia arriba), golpe (hacia
delante, lo más extendido) y final.

### Paso 3: me lo pasas

Guarda la imagen de poses en `tools/pixel/ref/chatgpt/<clase>_poses.png` (y la del paso 1 como
`<clase>_perfil.png`). Con eso yo:

1. Recorto cada casilla por la cuadrícula y quito el magenta.
2. La reduzco al tamaño de la barra (~42 px de alto), con la paleta del juego y su contorno.
3. Alineo los pies en el suelo y el centro del cuerpo, aunque ChatGPT se haya desviado unos píxeles.
4. Genero los fotogramas intermedios entre poses clave (como ahora, pero partiendo de dibujos de perfil de
   verdad), y pongo los tiempos, el momento del impacto y los efectos: estelas, chispas, brillos.

### Reglas que salen de la conversación anterior

- **Un personaje por conversación**, o al menos por imagen. Con 13 a la vez los diseños se desvían.
- **Adjunta siempre la referencia**: en el paso 1 el sprite del pack, en el paso 2 el perfil aprobado.
- **Pide solo imágenes.** Nada de ZIP, JSON, spritesheets ni "ciclos de animación": ahí es donde inventa.
- **Corrige casilla a casilla.** Si una pose sale mal: "rehaz solo la casilla 5, …".
- Si cambia el tamaño del personaje entre casillas, díselo explícitamente: "en la casilla 3 es más grande que en la
  1, iguálalo".

### Monstruos

El mismo método, con dos cambios: sin referencia del pack (descríbelo en el paso 1) y también mirando a la
**derecha** (yo los volteo al importar). Plantilla del paso 1:

```
Diseña un monstruo para un RPG pixel art chibi: [qué es], [2-3 rasgos: color, material, con qué ataca],
tamaño [pequeño / como una persona / grande]. Proporciones simpáticas pero amenazantes.
[luego, igual que el paso 1 desde "Dibújalo sobre la segunda imagen…"]
```

### Coherencia del grupo (para todos los personajes)

Para que ninguno salga más cabezón, más grande o con colores de otro juego, todos se hacen contra **la línea
gráfica** (§0, `tools/pixel/ref/estilo/linea_grafica.png`: el cazador y la santa), que manda sobre todo lo de esta
sección. Las medidas de tamaño siguen las del paladín v3 (`tools/pixel/ref/estilo/ancla_estilo.png`):

| Medida | Valor del ancla |
|---|---|
| Lienzo | 64×64 |
| Altura de la figura | 60 px (de la punta del pelo a las suelas) |
| Cabeza | ~22 px, algo más de un tercio de la altura (unas 2,7 cabezas) |
| Contorno | oscuro de 1 px, casi negro azulado, en todo el borde |
| Luz | desde arriba a la izquierda; 3-4 tonos por material |
| Metal | acero gris azulado con brillos casi blancos, y ribetes dorados |
| Piel | la misma gama clara y cálida en todos |

#### En PixelLab (lo hago yo así en cada personaje)

- `style_image` = el ancla, con `style_options`: contorno, sombreado y detalle **sí**, paleta de colores **no**
  (si no, todos saldrían azul y oro como el paladín).
- `palette` = la paleta del juego (`tools/pixel/palette.json`), para que los colores sean los del mundo.
- Mismo lienzo (64×64), misma vista (`side`, 2 direcciones) y misma frase de proporciones en la descripción.

#### Bloque fijo para pegar al final de cualquier prompt (PixelLab o ChatGPT)

```
Mismo estilo que la imagen de referencia del grupo: chibi, cabeza grande de algo más de un tercio de la altura
total (unas 2,7 cabezas de alto), cuerpo corto y robusto, misma altura que el personaje de referencia.
Contorno oscuro de 1 píxel casi negro azulado. Luz desde arriba a la izquierda, sombreado por bloques con 3-4
tonos por material. Metal: acero gris azulado con brillos casi blancos y ribetes dorados. Piel clara y cálida.
Colores saturados pero no fluorescentes; un color principal por personaje, más metal y un acento.
De perfil mirando a la derecha. Sin fondo, sin sombra en el suelo, sin efectos.
```

En ChatGPT, adjunta además `ancla_estilo.png` como segunda imagen y di: "la segunda imagen es la referencia de
estilo y proporciones del grupo; el nuevo personaje tiene que poder estar a su lado sin desentonar".

#### Reparto de colores por clase

Un color principal distinto por clase, para que se distingan en la fila y a la vez combinen:

| Clase | Color principal | Acento |
|---|---|---|
| Paladín | azul | dorado |
| Espadachín | negro | plata |
| Ninja | rojo oscuro | negro |
| Asesino | azul marino / violeta oscuro | rojo |
| Sacerdotisa | blanco | dorado y azul claro |
| Monstruos | verdes, marrones, morados apagados | un color vivo en ojos o arma |

#### Comprobación al importar

Al meter un personaje en el juego genero `tools/pixel/ref/estilo/grupo.png`: todos los héroes en reposo, a
tamaño de juego y ampliados, sobre la misma línea de suelo, con una línea guía a la altura del cuello del ancla.
Si alguno sobresale de cabeza o desentona de color se ve de un vistazo, y se corrige antes de gastar en sus
animaciones (se puede crear solo el personaje base, mirarlo en esta hoja, y animarlo después).

### De una imagen cualquiera a un personaje del grupo

Cuando me pases la imagen de un personaje (un dibujo, una captura, una foto de una figura, un boceto tuyo), te
devuelvo el prompt listo para convertirlo en uno de los nuestros. Lo que hago:

Si es un personaje de otra obra (un jefe de un juego, un personaje de anime), lo convierto en uno **inspirado** en él
para la torre: con su esencia (silueta, colores, arma, ese detalle que lo hace inconfundible) pero con nombre y
diseño propios dentro de nuestro estilo, no una copia exacta.

1. **Saco sus rasgos**: qué es (clase o monstruo), pelo (corte y color), ojos, ropa y armadura por capas, arma y
   en qué mano, escudo u otros objetos, y los 2-3 detalles que lo hacen reconocible (una cicatriz, un emblema, una
   bufanda).
2. **Lo adapto a nuestras reglas**, y te digo qué cambié y por qué:
   - Proporciones chibi del ancla, aunque el original sea realista.
   - De perfil mirando a la derecha, con el arma (o el escudo) en el lado de delante y las piernas a la vista.
   - Lo que no se leería a 42 px o estorba al animar (capas hasta el suelo, alas enormes, detalles diminutos), lo
     acorto o lo simplifico.
   - Sus colores llevados a la paleta del juego. Si choca con el color de otra clase, te propongo un ajuste.
3. **Te doy el prompt** en las dos versiones: la de PixelLab (que lanzo yo) y la de ChatGPT (para que la pegues tú),
   cada una con el bloque de coherencia al final.

Plantilla que relleno:

```
[chibi] [clase/qué es] para un RPG pixel art, de perfil mirando a la DERECHA.
Pelo: [corte], [color]. Ojos: [color]. [Rasgo de la cara si lo hay].
Ropa: [capa interior], [armadura o prenda principal en su color principal], [acento].
Lleva [arma] en la mano de delante, [cómo la sujeta]; [escudo u objeto] en [dónde].
Rasgos que lo identifican: [2-3 detalles].
Pose neutra: de pie, rodillas un poco flexionadas, piernas a la vista, [arma baja / en guardia].
[Bloque fijo de coherencia]
```

Después del primer dibujo, lo meto en `grupo.png` junto al resto antes de pedir animaciones.

### Referencia con ChatGPT para PixelLab (el camino elegido)

ChatGPT diseña y PixelLab anima. A ChatGPT solo se le pide **una hoja con dos vistas del mismo personaje**: de frente
(PixelLab la necesita mirando a cámara para girarlo) y de perfil mirando a la derecha (la que se ve en el juego).
Los píxeles grandes y limpios dejan recuperar la cuadrícula al reducirla.

Adjuntos: `tools/pixel/ref/pack/<clase>.png` (el diseño) y, si quieres ese acabado, un fotograma de
`tools/pixel/ref/pixellab/paladin/v2/` (el estilo gótico que gustó). Prompt del paladín:

```
Crea una hoja de personaje en pixel art de un paladín para un RPG 2D, con el diseño de la primera imagen
(pelo rubio despeinado, armadura de placas azul con filigrana dorada, tabardo blanco con cruz dorada, capa azul
corta, escudo de cometa azul con cruz dorada, espada corta) y el acabado de la segunda imagen si la adjunto:
armadura gótica ornamentada, hombreras grabadas, sombreado oscuro y dramático, mucho detalle.

Proporciones chibi como el resto del grupo: cabeza grande, algo más de un tercio de la altura (unas 2,7 cabezas).

En la misma imagen, el MISMO personaje dos veces, al mismo tamaño, uno al lado del otro, de cuerpo entero:
1. A la izquierda, DE FRENTE, mirando directamente a la cámara, de pie, brazos un poco separados del cuerpo,
   el escudo en el brazo izquierdo y la espada baja en la mano derecha.
2. A la derecha, DE PERFIL mirando hacia la DERECHA, como en un juego de plataformas, con el pecho un poco girado
   hacia la cámara: el escudo en el brazo de delante, sujeto delante del cuerpo y bien visible; la espada baja en
   la mano de atrás; rodillas un poco flexionadas y las dos piernas a la vista.

Pixel art de verdad: píxeles grandes, cuadrados y nítidos, todos del mismo tamaño, sin difuminado ni
antialiasing, como un sprite de unos 96 píxeles de alto ampliado 8 veces. Contorno oscuro de 1 píxel, pocos
colores, sombreado por bloques.

Fondo de un solo color liso, magenta (#FF00FF), sin degradado. Sin sombra en el suelo, sin efectos, sin brillos,
sin texto, sin marcos. Los dos personajes separados entre sí, sin tocarse ni salirse de la imagen.
```

**Ojo:** con dos vistas ChatGPT tiende a dibujar las dos de frente y a alargar el cuerpo. Lo que funcionó con el
cazador fue pedir **una sola figura de perfil** y adjuntar como referencia de estilo el cazador aprobado
(`tools/pixel/ref/chatgpt/cazador_ref.webp`): PixelLab crea el personaje desde la vista de perfil.

Guárdala como `tools/pixel/ref/chatgpt/<clase>_ref.png`. Con eso recorto las dos vistas, quito el magenta,
recupero la cuadrícula de píxeles y se la paso a PixelLab: la vista de frente como referencia para crear el
personaje y la de perfil como ancla de estilo, y luego pido las animaciones.

### PixelLab

PixelLab (pixellab.ai) dibuja de perfil y genera las animaciones cuadro a cuadro. Es el camino elegido para los
personajes del juego: el paladín ya está hecho así. La cuenta gratis trae 40 generaciones para empezar y luego 5 al
día (se acumulan hasta 20); el plan más barato son 12 $/mes.

Tiene un servidor MCP para manejarlo desde un asistente de programación. La clave (API token) está en
https://www.pixellab.ai/account, con la sesión iniciada, y los pasos para cada asistente en
https://www.pixellab.ai/mcp (la dirección api.pixellab.ai/mcp es el servidor, no una página: en el navegador da
"Method Not Allowed").
