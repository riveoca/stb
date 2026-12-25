# Cambios

Todos los cambios importantes de STB se anotan aquí.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y las versiones
siguen [Versionado Semántico](https://semver.org/lang/es/).

## [Sin publicar]

### Añadido

- **Personaje por capas** en la creación: junto a los personajes ya dibujados se puede montar uno eligiendo pelo y su
  color, ropa, calzado y casco; el cuerpo cambia con el sexo y el arma con la que elijas. Se ve en movimiento antes de
  empezar (un clic pasa a la siguiente animación) y se guarda con la partida. Los dibujos son **provisionales**: los que
  faltan están en `docs/SPRITES.md`. Las partidas guardadas y los demás personajes se ven igual que antes.

### Documentación

- **Línea gráfica** del juego (`docs/ARTE.md` §0): el concepto y las medidas sacados del cazador y la santa, para
  personajes, monstruos, escenarios, objetos, interfaz y efectos, con el prompt para cualquier encargo y su hoja de
  referencia `tools/pixel/ref/estilo/linea_grafica.png`.

## [1.22.0] - 2026-12-23

### Añadido

- **Crea tu personaje** al empezar partida y tras cada muerte: nombre, sexo, arma inicial y aspecto (los colores de
  ese personaje). Se recuerda para la próxima vez. La partida no avanza hasta que pulsas «Empezar». Pelo, ropa y
  cuerpo según el sexo llegarán con los dibujos por capas.

## [1.21.0] - 2026-12-23

### Añadido

- **Tablón de misiones** (menú ☰ → «Misiones»): cuatro encargos que cambian cada amanecer (cazar un monstruo,
  despejar oleadas, abatir monstruos raros, traer materiales, descubrir lugares). Se llevan hasta tres, se aceptan
  en la ciudad y se cobran al volver: oro, experiencia y a veces materiales o una pieza. En modo automático el grupo
  las coge solo.
- **Herrería** (menú ☰ → «Herrería», en la ciudad): los monstruos dejan materiales según lo que son (cuero, hueso,
  hierro, plata, cristal, obsidiana… y los fantásticos más arriba), que se apilan en la bolsa. Con ellos se forja un
  arma eligiendo el material de la hoja y el de la empuñadura, o una armadura, pagando el trabajo en oro. En el
  inventario se puede **desmontar** una pieza para recuperar materiales. En modo automático el grupo forja solo para
  quien va peor equipado.

## [1.20.5] - 2026-12-23

### Añadido

- **Colores para todos los personajes básicos**, no solo el paladín: la sacerdotisa con el pelo castaño, negro,
  plateado, pelirrojo o rosa; el estoque con la bufanda azul, verde, morada, dorada o blanca; las dagas con la capucha
  verde, parda, gris, azul o granate y los detalles a juego. Cada aspirante que llega trae uno al azar y se nombra por
  él («bufanda azul»). La lista sale de `tools/pixel/variants.py` a `src/data/looks.json`. La espada tendrá los suyos
  cuando tenga su dibujo nuevo.

## [1.20.4] - 2026-12-23

### Corregido

- El estoque nuevo vuelve a llevar el arma del material que le toca (hierro, oro, obsidiana…): al cambiar su dibujo
  se había quedado sin la máscara que dice qué píxeles son la hoja y cuáles la empuñadura. Ahora se saca del propio
  dibujo (`tools/pixel/masks.py`). Las dagas y la sacerdotisa llevan el arma como está dibujada: la del cuerpo tapa
  las dagas y el báculo es del mismo oro que el pelo, y no se pueden separar bien.

## [1.20.3] - 2026-12-23

### Cambiado

- **Dagas nuevas**: el asesino encapuchado, hecho con PixelLab como el cazador, la sacerdotisa y el estoque: de
  perfil, chibi, con la capa en jirones, y reposo agachado, carrera, doble puñalada, golpe y muerte animados cuadro a
  cuadro. Sustituye a la marioneta del pack de ChatGPT.

## [1.20.2] - 2026-12-14

### Cambiado

- **Estoque nuevo**, hecho con PixelLab como el cazador y la sacerdotisa: de perfil, chibi, con la bufanda roja al
  viento, y reposo en guardia, carrera, estocada, golpe y muerte animados cuadro a cuadro. Sustituye a la marioneta
  del pack de ChatGPT.

## [1.20.1] - 2026-12-14

### Cambiado

- **Sacerdotisa nueva**, hecha con PixelLab como el cazador y el paladín: de perfil, chibi como el resto del grupo,
  con reposo, carrera, ataque (apunta el báculo como un conjuro), golpe y muerte animados cuadro a cuadro. Sustituye
  a la marioneta del pack de ChatGPT.

## [1.20.0] - 2026-12-14

### Cambiado

- **Inventario visual**, como en Minecraft o Resident Evil: cada personaje con su cara y sus tres casillas (arma,
  armadura, abalorio) con el dibujo de la pieza, el borde del color de su rareza y una barrita de durabilidad; la
  bolsa es una cuadrícula de 20 casillas con las raciones y pociones apiladas y su cantidad. Al pulsar una pieza se
  ve su detalle.
- **Aspirantes en tarjetas**: la cara, el nivel, el progreso de su petición, la paciencia y tres botones: ✔
  reclutar (o contratar, o cambiar por el de menos nivel), ✖ rechazar y ⬡ estadísticas.

### Añadido

- **Estadísticas en hexágono**, al estilo de SAO: ataque, defensa, vida, velocidad, esquiva y crítico, con la media
  del grupo en línea discontinua para comparar. Desde el inventario y desde los aspirantes.
- Iconos de pixel art de las piezas de equipo (`tools/pixel/items.py`).

## [1.19.0] - 2026-12-14

### Añadido

- Atajo **Ctrl+Alt+H** para ocultar el juego al momento y volver a mostrarlo (por ejemplo, antes de compartir
  pantalla); el juego sigue corriendo. En GNOME se registra con `scripts/atajo-gnome.sh`, que no toca los demás
  atajos.

## [1.18.1] - 2026-12-11

### Cambiado

- Botín menos generoso (1 % por monstruo, 20 % por élite) y rarezas altas más raras.
- Script `scripts/release.sh` para publicar versiones, instalación en los README y licencia en `LICENSE`.

### Corregido

- `release.sh` acepta archivos que ya tienen la versión.

## [1.18.0] - 2026-12-11

### Añadido

- Inventario en la vista ampliada (menú → Inventario): estadísticas y piezas de cada personaje en el color de su
  rareza, con su detalle al pulsarlas, la bolsa y los precios del mercado.

## [1.17.0] - 2026-12-11

### Añadido

- Equipo con rarezas (común, poco común, raro, épico, legendario) en tres huecos: arma, armadura y abalorio. La
  rareza sube poder y durabilidad, da bonificaciones y puede traer una habilidad pasiva (Vampirismo, Espinas,
  Segundo aliento, Certero, Esquivo, Avaricia, Robusto) o activa (Trueno, Plegaria, Barrera).
- Botín: los monstruos dejan equipo a veces (los élite más y mejor) y el grupo se pone solo lo que es mejor.
- Mercado: precios base en oro que suben un 15 % por piso, con inflación al comprar, deflación al vender, vuelta
  diaria a lo normal y noticias (mala cosecha, caravana de armeros, feria…). La tienda paga el 40 %.

### Cambiado

- Los aspirantes se reclutan gratis; solo se contrata con oro a los mercenarios.
- La bolsa apila: 10 raciones o 5 pociones por hueco; cada pieza de equipo ocupa uno.
- Los textos hablan del jugador en segunda persona («Te equipas…», «Te bloqueas…»).

## [1.16.0] - 2026-12-11

### Añadido

- Vuelta a la ciudad cuando el grupo está agotado, con los nervios al límite, con armas rotas o sin comida (en
  farmeo solo; en modo activo como decisión). El camino lleva tiempo y comida.
- Bolsa de 20 huecos sin peso: lo que no cabe no se recoge ni se compra.
- Buenos momentos que suben la moral: aurora, canciones junto a la hoguera, amanecer, manantial, arcoíris, fruta,
  banquete en la taberna.

### Cambiado

- Empiezas solo: el grupo se forma con los aspirantes; con el grupo lleno se puede cambiar al de menos nivel.
- Todo se paga en la ciudad: herrería, pociones (se guardan entre salidas), taberna y posada por persona; al raso
  ya no roban.
- Subir de nivel cuesta más (+27 % por nivel) y los monstruos muy flojos dan poca experiencia.
- Al morir tu personaje se reinicia todo (piso 1, sin oro, solo); solo queda el Monumento.
- Textos neutros: «se bloquea y no ataca» en vez de «se queda paralizado».

## [1.15.0] - 2026-12-11

### Cambiado

- La vista minimizada vuelve a mostrar vida, comida y oro con icono y número.
- El campamento (carpas y fogata) queda en el centro del descanso y los aspirantes esperan a ambos lados,
  mirando hacia él.

## [1.14.0] - 2026-12-11

### Añadido

- Datos minimizados con «+ datos», que abre encima del descanso todos los datos con su nombre, cordura incluida.

### Cambiado

- El descanso queda pegado a los datos, a la izquierda, y caben hasta 8 aspirantes.

## [1.13.0] - 2026-12-11

### Añadido

- Carita con el estado del grupo en la barra compacta (😄 felices, 🙂 bien, 🥱 cansados, 😫 hambre, 😰 tensos,
  😔 desanimados…), con el detalle al pasar el ratón.

## [1.12.0] - 2026-12-11

### Cambiado

- Barra compacta más corta: a la izquierda solo quedan piso, vida y oro; el resto solo cuando algo va mal. Caben
  hasta 5 aspirantes.

## [1.11.1] - 2026-12-11

### Corregido

- La barra se descolocaba al volver de la suspensión: un vigilante la devuelve a su sitio al despertar, cuando el
  sistema la mueve o cambia de escala, y cada pocos segundos.

## [1.11.0] - 2026-12-11

### Añadido

- Materiales de fantasía: mithril, adamantita, oricalco, hierro estelar y colmillo de dragón en la hoja; madera
  élfica, mithril y hueso de dragón en la empuñadura; encantamientos de rayo, luz y sombra. Son raros y solo salen
  a partir de cierto piso.

## [1.10.0] - 2026-12-11

### Añadido

- Armas hechas de materiales por partes: la hoja (o la cabeza de la maza) y la empuñadura (o el mango) tienen cada
  una su material, que cambia el daño, la durabilidad, el manejo y contra qué monstruos va mejor, y un
  encantamiento opcional. El dibujo lo muestra. Los monstruos tienen naturaleza (bestia, no muerto, espectro,
  acorazado…).

## [1.9.0] - 2026-12-11

### Añadido

- Variantes de arma en los héroes genéricos: hoja de oro, obsidiana o cristal, o encantada con fuego, hielo,
  sangre o veneno.

## [1.8.0] - 2026-12-11

### Añadido

- Supervivencia de fondo: comida, cordura, fatiga y moral. Cambian la fuerza del grupo y quién quiere unirse, pero
  no matan por sí solas; el grupo compra comida y descansa en la ciudad.

## [1.7.0] - 2026-12-11

### Añadido

- Personajes genéricos y únicos: los genéricos aparecen con una variante de aspecto (seis colores del paladín) y
  una de las dos habilidades de su arma; los únicos, como Jin-Woo, el Cazador de Sombras, tienen aspecto, carácter,
  habilidad e historia fijos, solo hay uno y si muere no vuelve.

## [1.6.1] - 2026-12-11

### Corregido

- Los aspirantes ya no gastan comida ni acumulan tensión mientras esperan.

## [1.6.0] - 2026-12-11

### Añadido

- Con aspirantes esperando, el lado izquierdo es el lugar de descanso de la zona: la ciudad, un pueblo o un
  campamento. Los aspirantes se ven desaturados y en reposo.

## [1.5.0] - 2026-12-11

### Añadido

- En la vista mínima los aspirantes esperan en el lado izquierdo de la barra, con su barra de paciencia; al
  pulsarlos se abre su panel.

## [1.4.0] - 2026-12-11

### Añadido

- Aspirantes: junto a una fogata esperan aventureros que quieren unirse, cada uno con su historia, una petición
  (una prueba de valía, un pago, un favor o una condición del grupo) y una paciencia según su carácter; si no se
  cumple a tiempo, o algo les disgusta, se marchan. Se ven en el menú ☰ → «Aspirantes».

## [1.3.1] - 2026-12-11

### Corregido

- Los héroes ya no se superponen en la tira: el grupo va en una sola línea, separado según lo que ocupa cada uno.

## [1.3.0] - 2026-12-11

### Añadido

- Trampa de pruebas para revivir a los compañeros caídos (menú ☰ → «Trampa: revivir»), solo en desarrollo: la
  versión publicada mantiene la muerte permanente.

## [1.2.0] - 2026-12-11

### Cambiado

- El cazador es el aspecto de las dagas (Kael).

## [1.1.0] - 2026-12-11

### Añadido

- Hoja del cazador hecha con PixelLab (reposo, carrera, ataque, golpe y muerte); el importador puede quitar cuadros
  de una animación y conservar los brillos propios del sprite.

## [1.0.1] - 2026-12-11

### Cambiado

- Una sola guía de arte en `docs/ARTE.md` y lo común de las hojas de sprites en `sheet.py`.

### Corregido

- La paleta de los sprites da el mismo color sin importar el orden en que se generan los héroes: regenerar uno ya
  no cambia el sombreado de los demás.

## [1.0.0] - 2026-12-09

### Añadido

- El juego en la barra de tareas de Ubuntu: vista mínima en la fila del dock y vista completa encima de él, con la
  zona de clics limitada a lo dibujado y un icono en la bandeja.
- Simulación del grupo: combate, encuentros, decisiones, riesgo y muerte permanente, con modo farmeo y modo activo.
- Pisos con biomas (ciudad, pradera, bosque, humedal, desierto, nieve, cueva, ruinas y vacío) y día y noche.
- Cinco héroes animados con un ataque propio por clase; el paladín, dibujado y animado con PixelLab.
- Menú desplegable en las dos vistas (salir al campo, mapa, cambiar de vista, apagar).
- Guardado automático de la partida.
- Herramientas de arte en `tools/pixel/`.
- README en español e inglés, licencia, CI (compilación y pruebas), Release con el `.deb`, Dependabot y plantillas
  de issues y PR.

[1.0.0]: https://github.com/riveoca/stb/releases/tag/v1.0.0
[1.0.1]: https://github.com/riveoca/stb/compare/v1.0.0...v1.0.1
[1.1.0]: https://github.com/riveoca/stb/compare/v1.0.1...v1.1.0
[1.2.0]: https://github.com/riveoca/stb/compare/v1.1.0...v1.2.0
[1.3.0]: https://github.com/riveoca/stb/compare/v1.2.0...v1.3.0
[1.3.1]: https://github.com/riveoca/stb/compare/v1.3.0...v1.3.1
[1.4.0]: https://github.com/riveoca/stb/compare/v1.3.1...v1.4.0
[1.5.0]: https://github.com/riveoca/stb/compare/v1.4.0...v1.5.0
[1.6.0]: https://github.com/riveoca/stb/compare/v1.5.0...v1.6.0
[1.6.1]: https://github.com/riveoca/stb/compare/v1.6.0...v1.6.1
[1.7.0]: https://github.com/riveoca/stb/compare/v1.6.1...v1.7.0
[1.8.0]: https://github.com/riveoca/stb/compare/v1.7.0...v1.8.0
[1.9.0]: https://github.com/riveoca/stb/compare/v1.8.0...v1.9.0
[1.10.0]: https://github.com/riveoca/stb/compare/v1.9.0...v1.10.0
[1.11.0]: https://github.com/riveoca/stb/compare/v1.10.0...v1.11.0
[1.11.1]: https://github.com/riveoca/stb/compare/v1.11.0...v1.11.1
[1.12.0]: https://github.com/riveoca/stb/compare/v1.11.1...v1.12.0
[1.13.0]: https://github.com/riveoca/stb/compare/v1.12.0...v1.13.0
[1.14.0]: https://github.com/riveoca/stb/compare/v1.13.0...v1.14.0
[1.15.0]: https://github.com/riveoca/stb/compare/v1.14.0...v1.15.0
[1.16.0]: https://github.com/riveoca/stb/compare/v1.15.0...v1.16.0
[1.17.0]: https://github.com/riveoca/stb/compare/v1.16.0...v1.17.0
[1.18.0]: https://github.com/riveoca/stb/compare/v1.17.0...v1.18.0
[1.18.1]: https://github.com/riveoca/stb/compare/v1.18.0...v1.18.1
[Sin publicar]: https://github.com/riveoca/stb/compare/v1.22.0...HEAD
[1.19.0]: https://github.com/riveoca/stb/compare/v1.18.1...v1.19.0
[1.20.0]: https://github.com/riveoca/stb/compare/v1.19.0...v1.20.0
[1.20.1]: https://github.com/riveoca/stb/compare/v1.20.0...v1.20.1
[1.20.2]: https://github.com/riveoca/stb/compare/v1.20.1...v1.20.2
[1.20.3]: https://github.com/riveoca/stb/compare/v1.20.2...v1.20.3
[1.20.4]: https://github.com/riveoca/stb/compare/v1.20.3...v1.20.4
[1.20.5]: https://github.com/riveoca/stb/compare/v1.20.4...v1.20.5
[1.21.0]: https://github.com/riveoca/stb/compare/v1.20.5...v1.21.0
[1.22.0]: https://github.com/riveoca/stb/compare/v1.21.0...v1.22.0
