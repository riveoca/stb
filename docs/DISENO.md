# STB — Documento de diseño

> Juego idle de rol que vive en la barra de tareas (la fila del dock de Ubuntu). Un grupo de aventureros sube,
> piso a piso, una torre flotante de 100 pisos. Proyecto personal, reescrito desde cero; `taskbar-legion` es solo
> una referencia de cómo resolver cosas (motor, ventana superpuesta, guardado).

Este documento es la fuente de verdad del diseño. Cuando algo cambie, se cambia aquí primero.

---

## 1. Ambientación

**La Torre.** Un castillo de cien pisos flota sobre un mar de nubes. Cada piso es un mundo entero: su ciudad, sus
campos, sus mazmorras y, en lo más alto, el laberinto que lleva a la sala del jefe. Solo derrotando al jefe de un
piso se abre la escalera al siguiente.

**Los aventureros.** Miles de jugadores quedaron atrapados dentro de este mundo virtual; la única salida es llegar
a la cima. La mayoría se quedó en las ciudades de los primeros pisos. Unos pocos forman la **primera línea**: los
grupos que van abriendo pisos nuevos. El jugador dirige uno de esos grupos.

**Tono.** Aventura con algo de peso: los pisos se abren con esfuerzo, el grupo crece, hay compañeros que van y
vienen. Nada de magia ofensiva: todo es acero y **habilidades de arma** (golpes especiales que se cargan con el
combate).

Los nombres de pisos, ciudades, jefes y personajes son propios de STB (ver §9 — se generan o se escriben aquí).

---

## 2. Bucle de juego: dos modos

El juego tiene **dos modos**. Se cambia de uno a otro desde la ciudad.

### Modo farmeo (pasivo)

Como un idle clásico: el grupo pelea solo, sin pedirte nada, mientras trabajas.

- Solo en **pisos y zonas ya abiertos**. **No avanza** pisos, laberintos ni historia.
- Sirve para lo que sostiene la subida: **oro**, **materiales** y **componentes** para fabricar armas y equipo
  (§7b), y algo de XP.
- **No es seguro del todo.** El grupo intenta retirarse a la ciudad cuando las cosas se ponen feas, pero la
  retirada puede fallar y alguien puede morir — también tu personaje. El riesgo depende de cómo esté preparado el
  grupo (§4d): farmear un piso fácil con buen equipo es casi seguro; uno exigente con el equipo roto, no.
- **Sin conexión:** al volver a abrir el juego se calcula lo que se farmeó mientras estaba cerrado (con un límite).

### Modo activo (la subida)

Lo único que **avanza** la torre: explorar el laberinto, abrir la sala del jefe, derrotarlo y seguir la historia.

- El combate sigue siendo automático, pero cada cierto tiempo surge una **decisión** y aparecen **botones** en el
  panel (también en la vista mínima, que se ilumina para avisarte).
- Decisiones rápidas (las complejas — estadísticas, equipo, quién va en el grupo — se hacen en la vista completa):

| Momento | Botones de ejemplo |
|---|---|
| Bifurcación en el laberinto | Izquierda · Derecha · Volver |
| Alguien con poca vida | Poción · Cambiar a retaguardia · Aguantar |
| Trampa o cofre sospechoso | Abrir · Desactivar (si hay daga) · Ignorar |
| Monstruo raro / grupo grande | Atacar · Rodear · Huir |
| Puerta del jefe | Entrar · Retirarse a la ciudad |
| Jefe en furia | Habilidad de arma ahora · Defender · Retirada |

- *Propuesta:* mientras una decisión espera, **el combate se pausa** (nada pasa por no estar mirando); si la
  pregunta lleva un reloj (p. ej. un golpe avisado del jefe), se elige la opción prudente al acabarse.
- Aquí la muerte es **real** (§4c).

```
            ┌─────────── MODO FARMEO (pasivo, seguro) ───────────┐
            │ pisos abiertos → oro · materiales · componentes · XP │
            └──────────────────────────┬──────────────────────────┘
                                       ▼
   Ciudad: herrería (fabricar) · taberna (reclutar) · misiones · equipar · posada
                                       ▲
            ┌──────────────────────────┴──────────────────────────┐
            │ MODO ACTIVO (decisiones, muerte permanente)          │
            │ laberinto → sala del jefe → piso siguiente · historia │
            └──────────────────────────────────────────────────────┘
```

### Encuentros (modo activo)

**Dónde pasa cada cosa.** El grupo siempre está en un sitio: la **ciudad** del piso o el **campo**. Cada salida
empieza en la ciudad (posada, mercado, gremio) y después sale al campo, donde vienen las oleadas. En la ciudad no hay
monstruos ni nada hostil espontáneo: solo gente y recados (rumores de taberna que apuntan lugares en el mapa,
encargos del gremio, carteristas, maestra de armas, templo, y mercaderes, herreros, juglares, voluntarios o riñas del
grupo). Cada encuentro dice dónde puede salir (`where`, por defecto el campo); si alguno intentara una emboscada
dentro de la ciudad, la guardia lo impide. Ritmo de pruebas: 40 s en la ciudad, una tirada cada 4 s. Más adelante
(fase 3) habrá más tipos de zona (bosque, pantano, mazmorra…) con sus propios eventos.

Entre oleadas, de vez en cuando (≈ 15 % por oleada, nunca seguidos) pasa algo en el camino y el grupo se para a
decidir. Son **datos** (`src/data/encounters.ts`): añadir uno nuevo no toca el motor.

- **Rutas:** bifurcaciones (ruta salvaje: más peligro y más oro durante varias oleadas · camino principal · atajo
  arriesgado), niebla, rastros.
- **Lugares:** ruinas, criptas, cuevas, santuarios, pozos, cofres.
- **Naturaleza:** ríos crecidos, hierbas, fogatas.
- **Gente (NPC):** mercader, herrera, ermitaño, juglar, bandidos, heridos, voluntarios, duelos, un niño perdido.
- **El propio grupo:** discusiones entre compañeros (alguien puede marcharse).
- **Cadenas:** un resultado puede llevar a otro encuentro (ruinas → cripta, cueva → fondo de la cueva, niño →
  aldea agradecida, camino principal → alguien que pasa).
- **Variedad:** nombres de personas, lugares y objetos se generan al azar (`src/data/names.ts`).
- **Pruebas de habilidad** (fuerza · agilidad · saber · carisma): las intenta el más indicado del grupo; la
  probabilidad sale del nivel frente a la zona, el arma, los rasgos y el estado del equipo, y **siempre queda entre
  el 15 % y el 85 %**: difícil, nunca imposible. El botón muestra la probabilidad.
- **Efectos:** oro, pociones, vida, experiencia, reparar o mejorar equipo, efectos durante N oleadas (rutas,
  bendiciones, maldiciones, fama), emboscadas, reclutas que se unen (máx. 5) o compañeros que se van.
- La mayoría de los fallos hieren sin matar; los que pueden matar (trampas, derrumbes) lo dicen en el botón.
- **Todo tiene reloj** (20 s por defecto; 15 s los bandidos y los grupos grandes). Si no respondes, el encuentro
  sigue solo: los lugares se apuntan en el mapa, el camino sigue, y **la gente reacciona según su personalidad**.
- **Personalidades** (`src/data/moods.ts`): violento · orgulloso · cobarde · codicioso · amable · astuto. Cambian
  las probabilidades al hablar, lo que pasa al esperar (un retador violento ataca, uno orgulloso se burla y da mala
  fama, uno cobarde se va; un bandido codicioso cobra el doble; un mercader astuto os roba; un herido astuto
  fingía) y el rasgo con el que llega un recluta.
- **Variantes:** los títulos se dicen de varias maneras y los nombres se generan, para que no se repita.
- **Lugares a los que volver:** cofres, ruinas, criptas, cuevas y mazmorras se pueden dejar para luego («Volver
  luego», o solos si no respondes). Quedan en el **mapa** del piso (vista completa → Mapa). «Volver» pone al grupo
  en camino: tras la oleada puede pasar algo por el camino, y al llegar el sitio **puede haber cambiado**: igual,
  saqueado, con monstruos dentro, con otro grupo de aventureros (que reaccionan según su personalidad) o derrumbado.
  El mapa se conserva de batalla en batalla y se pierde si muere tu personaje.
- **Mazmorras:** sala a sala (monstruos, trampas, tesoro, altar, bifurcación); cada sala más honda es más dura; en
  la quinta, un guardián y su tesoro. Se puede salir y volver más tarde a la sala donde se dejó.

---

## 3. Los pisos

Cada piso es un **mundo** con zonas:

| Zona | Qué hay | Notas |
|---|---|---|
| **Ciudad** | Tablón de misiones, taberna (reclutar), tienda, posada (curar) | Segura: no hay combate |
| **Campos** | Monstruos comunes, recolección | Buenas para subir de nivel |
| **Mazmorra** (0–2 por piso) | Monstruos más duros, cofres, un mini-jefe | Mejor botín |
| **Laberinto** | Camino al jefe; hay que **explorarlo** (barra de progreso) | Al 100 % se abre la sala del jefe |
| **Sala del jefe** | El jefe de piso | Una vez derrotado, queda abierta la escalera |

- **Jefes de piso:** uno por piso. Cada **10 pisos**, un jefe de **muro** mucho más duro (pisos 10, 20 … 100).
- **Tema por tramos de 10 pisos** (bioma, paleta y monstruos): praderas, bosque, desierto, ciénaga, montaña,
  ciudad en ruinas, hielo, volcán, cristal, y la cima.
- **Volver atrás:** se puede ir a cualquier piso ya abierto (para farmear, hacer misiones o reclutar).
- **Escala:** la dificultad sube de forma continua piso a piso, con saltos en los muros. Sin modos de dificultad
  aparte: es una sola subida larga hasta el piso 100.

---

## 4. Aventureros y reclutamiento

### 4a. Tu personaje

Al empezar creas a **tu personaje** (nombre, sexo, arma inicial y aspecto: uno de los ya dibujados, o por capas, con
su pelo, ropa, calzado y casco; ver [SPRITES.md](SPRITES.md)). **Empiezas solo**: el grupo se forma con los
aspirantes que se unen en el descanso (§4b-bis). Va siempre en el grupo y es el único que no se puede despedir ni
cambiar. **Si muere, la partida termina** (§4c).

### 4b. Compañeros

**Grupo activo:** hasta **5** (tu personaje + 4). **Plantilla:** más (empieza en 8 plazas; se amplía).

**Reclutar** (taberna de cada ciudad): aparecen candidatos **aleatorios** que se renuevan cada cierto tiempo.
Cada candidato tiene:

- **Arma** (define su papel y sus habilidades): espada y escudo (tanque) · espada a una mano · estoque · daga ·
  espadas dobles · hacha · lanza · maza (apoyo/curación con objetos y gritos de ánimo).
- **Rareza:** común · poco común · raro · épico · legendario (más estadísticas base y más rasgos).
- **Rasgos** (1–3): pequeños modificadores con personalidad — *Madrugador*, *Temerario*, *Avaricioso*,
  *Leal*, *Cobarde*… (unos buenos, otros con pega).
- **Nivel** cercano al piso donde se recluta.
- **Coste** de contratación en monedas.

**Despedir** a alguien libera la plaza. **Moral** (opcional, fase posterior): rasgos y derrotas la suben o bajan.

### 4b-bis. Aspirantes: los que esperan para unirse

A la **izquierda de la tira** está el **lugar de reposo** de la zona (una fogata con su tienda): el borde de la
ciudad o el campamento. Ahí aparecen, en reposo, **aspirantes**: aventureros dispuestos a unirse al grupo, cada uno
con su **historia**, su **petición** y su **paciencia**. Caben hasta ocho a la vez (en la vista ampliada se ven los tres primeros; todos en el panel y en la barra compacta).

- **Peticiones** (lo que piden para unirse):
  - **Prueba de valía:** matar N monstruos, aguantar N oleadas seguidas sin retirarse, tumbar a un monstruo raro.
  - **Pago:** oro, más cuanto mejor es el aspirante (y más si es codicioso).
  - **Favor con historia:** «los jabalíes arrasaron mi granja: acaba con 8», «las arañas se llevaron a mi hermano».
    Se cumple matando a ese monstruo de la zona.
  - **Condición del grupo:** «solo voy si hay un sanador», «no viajo con cobardes», «solo con un líder de nivel N».
- **Paciencia:** cada uno espera un tiempo que depende de la petición y de su **carácter** (las personalidades de
  los encuentros, `src/data/moods.ts`): el amable espera mucho, el violento y el orgulloso poco. Además reaccionan:
  el cobarde se va si muere alguien del grupo, el orgulloso si el grupo se retira. Si se agota, se marchan.
- **Reclutar o contratar:** al cumplirse la petición sale una decisión («¿se une?»). Los aspirantes se **reclutan**
  gratis: se unen por lo que pidieron. Solo se **contrata** (con oro) a los **mercenarios**, los que piden oro: ese
  es su precio, y sin oro siguen esperando. También se contrata a los PNJ de utilidad (herrería, posada, taberna),
  que cobran por servicio. En modo farmeo se recluta solo si hay sitio.
- **Intercambio:** con el grupo lleno (5), la decisión ofrece **cambiarlo por** el miembro de menos nivel (nunca tu
  personaje) (el mercenario cobra igual). El que sale no se pierde: se queda esperando en la fogata y puede volver. En farmeo el
  grupo no se deshace solo (pospone).
- **Más adelante: el gremio.** Se desbloqueará un gremio donde los aspirantes formarán **equipos secundarios**.
  Por eso caben tantos en el descanso. La probabilidad de que vengan y se unan está alta para las pruebas; en el
  juego final bajará.
- **Se ven** en la tira con una barra de paciencia encima, y en el menú ☰ → «Aspirantes» con su historia, su
  petición, cuánto llevan y cuánto les queda.
- Siguen al grupo de batalla en batalla y se guardan con la partida; se pierden si muere tu personaje.
- Conviven con los encuentros de reclutas que se unen al momento (voluntarios, el retador vencido…).
- Ritmo de pruebas: sale uno nuevo de vez en cuando (más en la ciudad), paciencias de unos minutos.

### 4b-ter. Personajes genéricos y únicos

Quien puede unirse al grupo es de dos clases:

- **Genéricos.** Cualquier aventurero de un arma. Hay muchos y cada uno es distinto: al aparecer se sortea su
  **aspecto** (una de las variantes del arma, `LOOKS` en `src/data/heroes.ts`: en el paladín, sus colores de pelo y
  armadura, hechos con `tools/pixel/variants.py`; en los demás, el **arma** de otro material —oro, obsidiana,
  cristal— o con un efecto —fuego, hielo, sangre, veneno—, hechos con `tools/pixel/pack_heroes.py`), su **habilidad** (una de las dos del arma: la de `weapons.ts` o la de `ALT_SKILLS`),
  su carácter, su rasgo, su historia y su petición. Cada combinación es una persona distinta.
- **Únicos.** Una persona concreta, construida a partir de un personaje que nos gusta (el primero, Jin-Woo, el
  Cazador de Sombras). Solo hay uno: su aspecto, carácter, habilidad propia, historia y petición son fijos. Nunca
  aparece con variantes ni dos veces a la vez (en el grupo o esperando), y si muere queda en el Monumento y no
  vuelve en esa partida. Aparece en la fogata con poca probabilidad (`UNIQUE_CHANCE`) y solo cuando el grupo tiene
  el nivel que pide (`minLevel`).

Mientras esperan, los aspirantes se ven un poco desaturados y solo en reposo: no forman parte de la pelea.

### 4c. La muerte es permanente

- Un **compañero** que muere **desaparece para siempre**. *Propuesta:* su equipo se pierde con él, salvo lo que
  el grupo consiga recoger si gana el combate.
- Si muere **tu personaje**, **la partida termina y se empieza desde cero**.
- **Monumento** en la ciudad del piso 1: la lista de los caídos (nombre, piso, qué los mató).
- Herramientas para no morir: retirarse, pociones, la posada, cambiar posiciones, rasgos como *Cobarde* (huye
  antes) o *Temerario* (no huye nunca).
- **Al empezar de cero no se conserva nada** (piso 1, sin oro, solo, sin mapa ni aspirantes), salvo el
  **Monumento** de todas las partidas: es un personaje nuevo.
- La muerte puede pasar en **los dos modos** (en el farmeo, según el riesgo de §4d).

### 4d. Riesgo

Cada combate tiene un **riesgo** que el juego calcula y muestra (seguro · bajo · medio · alto · mortal), a partir de:

| Factor | Efecto |
|---|---|
| **Nivel** del grupo frente al del piso/zona | El más importante |
| **Equipo** (poder) | Mejor equipo, menos riesgo |
| **Estado del equipo** (durabilidad) | El equipo se desgasta al combatir; roto rinde mucho menos. Se repara en la herrería |
| **Salud** al entrar y entre combates | Se recupera en la posada o con pociones |
| **Composición** del grupo | Sin tanque o sin curación, sube |
| **Rasgos** | *Cobarde* se retira antes; *Temerario* nunca |

- La retirada automática se intenta al bajar de cierto umbral de vida; su éxito depende de lo mismo.
- En modo farmeo puedes fijar una **política de retirada** (prudente · normal · arriesgada): más prudente, menos
  botín pero menos muertes.

---

### 4e. Supervivencia de fondo

Cuatro factores que dan profundidad sin pedir clics (`src/sim/survival.ts`). Ninguno mata por sí solo: hacen al
grupo más débil o más firme y cambian quién quiere unirse. El grupo se ocupa de ellos solo, en los dos modos.

**Volver a la ciudad.** Cuando el grupo está agotado (fatiga 80), con los nervios al límite (tensión 85), con armas
rotas o sin comida (estas dos, solo si hay oro para remediarlo), vuelve a la ciudad: en farmeo solo; en modo activo
es una decisión (volver o seguir; si sigue, se vuelve a preguntar a los 3 minutos). **El camino cuesta**: la vuelta
lleva 30 s y la ida al campo 15 s, sin peleas pero comiendo por el camino.

**En la ciudad todo se paga con oro:** al llegar, la **herrería** repara lo que dé el oro y se compran **pociones**
hasta tener 4 (ya no se regalan en cada salida: se guardan y se compran); se compran **raciones**; las comidas en la
**taberna** se pagan (o salen de la bolsa si no hay oro); **dormir**: la posada (precio por persona) cura del todo,
quita el cansancio y calma; dormir al raso es gratis, cura la mitad y descansa algo (ya no te roban).

**La bolsa:** no hay peso, pero sí **20 huecos**: cada ración o poción ocupa uno. Lo que no cabe no se recoge ni se
compra.

**Buenos momentos** que suben la moral y calman: una **aurora** o **canciones junto a la hoguera** de noche, un
manantial, un arcoíris o un árbol con fruta de día, el **amanecer** tras una noche fuera, y en la ciudad algún
**banquete** en la taberna (cuesta oro).

| Factor | Sube / se gana | Baja / se pierde | Efecto |
|---|---|---|---|
| **Comida** (raciones del grupo, máx. 12, en la bolsa) | Se compra en la ciudad (precio según el piso); a veces queda algo entre los restos | Fuera de la ciudad, una ración por minuto por cada cinco; en la ciudad se come en la taberna (oro) | Sin comida, **hambre**: pegan un 15 % menos, baja la moral y sube la tensión |
| **Cordura** (tensión 0–100, por persona) | Muertes (el cobarde el doble), élites, oleadas de noche, quedarse con poca vida, hambre; más con la moral baja | En la ciudad | Desde 60 pegan un 8 % menos; desde 85 pueden **bloquearse** y perder un golpe |
| **Fatiga** (0–100, por persona) | Cada oleada (poco a poco: unas salidas de un cuarto de hora) | En la ciudad (del todo en la posada) | Desde 40, más lentos (hasta ×1,3) y esquivan menos (hasta la mitad) |
| **Moral** (0–100, del grupo) | Oleadas ganadas, élites, subidas de nivel | Muertes, retiradas, hambre; en la ciudad vuelve a 60 | Alta: +5 % de daño, vienen más aspirantes y esperan más; baja: lo contrario y la tensión sube más |

En la barra minimizada van la comida (icono y número) y una carita con el estado del grupo; con «+ datos», todo con
su nombre (cordura, fatiga, moral, bolsa…). Se guardan con la partida.

**Experiencia:** cada nivel cuesta un 27 % más que el anterior, y los monstruos muy por debajo del grupo (más de 5
niveles) dan cada vez menos (hasta un 10 %).

## 5. Combate

- Automático y **determinista** (misma semilla + mismas acciones = mismo resultado): se puede probar con tests y
  calcular el progreso sin conexión.
- Posiciones: **vanguardia** (recibe la mayoría de golpes) y **retaguardia**.
- Cada arma trae **2–3 habilidades de arma** que se cargan con los golpes y se lanzan solas.
- Estadísticas: vida, ataque, defensa, velocidad, crítico, esquiva.
- Los jefes tienen **patrones** (golpe en área avisado, fase de furia, invocar ayudantes).

---

## 6. Misiones

Hecho (`src/sim/quests.ts`). Un **tablón** en la ciudad con 4 encargos que cambian **cada amanecer**; se pueden
llevar hasta **3** a la vez (menú ☰ → «Misiones»). Solo se aceptan en la ciudad; en modo automático el grupo coge
solo los mejor pagados. Se cobran al volver a la ciudad.

| Tipo | Ejemplo | Cuenta |
|---|---|---|
| Caza | Caza 10: Jabalí cornudo | los de esa clase que caen |
| Oleadas | Despeja 8 oleadas en el campo | oleadas superadas |
| Monstruos raros | Abate 2 monstruos raros | élites abatidos |
| Recolección | Trae 6 de cuero | lo que hay en la bolsa (se entrega al cobrar) |
| Exploración | Descubre 2 lugares nuevos | lugares que quedan en el mapa |

Recompensas, según el piso y el esfuerzo: **oro**, **experiencia** repartida entre los vivos y, a veces,
**materiales** o una **pieza** poco común o rara. Dejar una misión la quita del todo. Pendiente: misiones de
historia, escolta y fichas de reclutamiento.

---|---|
| Caza | Derrota 40 lobos en los Campos del piso 3 |
| Recolección | Trae 10 hierbas (caen de monstruos o se recolectan) |
| Exploración | Explora el 50 % del laberinto |
| Mazmorra | Limpia la mazmorra del piso |
| Escolta / encargo | (fase posterior) |

Recompensas: monedas, XP, objetos, **fichas de reclutamiento** (candidatos de mayor rareza) y, a veces, plazas
extra en la plantilla. Hay **misiones de historia** (fijas) que acompañan la subida y explican el mundo.

---

## 7. Botín y equipo

Hecho (`src/data/items.ts`, `src/sim/gear.ts`):

- **Ranuras:** arma · armadura · abalorio. El arma decide quién es el aventurero: solo se equipa un arma de su tipo, y
  los personajes únicos conservan la suya.
- **Rarezas:** común, poco común, raro, épico, legendario. Multiplican poder (×1…×1,8) y durabilidad (×1…×1,5),
  dan 0–3 bonificaciones (daño, defensa, vida, crítico, esquiva, velocidad) y una probabilidad de **pasiva**
  (Vampirismo, Espinas, Segundo aliento, Certero, Esquivo, Avaricia, Robusto) y de **activa** (Trueno, Plegaria,
  Barrera, que saltan solas cada pocos golpes). No se dibuja: se nota en números, probabilidades y daño. Lo que sí se
  dibuja son los materiales del arma (`game/looks.ts`); la armadura no cambia el sprite (haría falta arte por pieza).
- **Botín:** 1 % por monstruo, 20 % por élite (y mejor rareza). Las rarezas altas salen más arriba en la torre. Va a
  la bolsa si cabe; el grupo se pone solo lo que es claramente mejor y guarda lo que se quita.
- **Durabilidad:** arma y armadura se desgastan en combate y rinden menos rotas (25 %); la herrería las repara.
- **Tienda (ciudad):** vende lo que sobra de la bolsa (al 40 %, según desgaste) y compra armadura o abalorio a quien
  no tenga, solo si el oro da para 5 veces su precio.

## 7c. Dinero y mercado

Hecho (`src/sim/market.ts`). Todo se paga en oro con una tabla de precios base del piso 1 (ración 2, poción 10,
punto de reparación 0,5, noche de posada 6 por persona; el equipo según su poder y rareza) que sube un **15 % por
piso**. Encima, cada mercancía tiene un **índice** (1 = su precio normal, entre 0,6 y 1,8):

- comprar mucho de algo lo **encarece** (inflación); vender mucho lo **abarata** (deflación);
- cada amanecer los índices vuelven un poco a 1 y oscilan algo;
- a veces hay noticias (mala cosecha, caravana de armeros, feria…) que mueven un índice de golpe.

El panel de inventario muestra cómo está cada mercancía frente a su precio normal.

## 7b. Fabricación

Hecho (`src/data/crafting.ts`, `src/sim/forge.ts`). La **herrería** de la ciudad (menú ☰ → «Herrería», solo en la
ciudad) convierte lo farmeado en equipo.

- **Materiales:** los monstruos dejan materiales según lo que son: las bestias cuero y hueso, los acorazados hierro
  y acero, los no muertos hueso y plata, los espectros plata y cristal, los de fuego obsidiana… (un élite siempre
  deja, y más). Los fantásticos (mithril, adamantita, madera élfica…) salen raras veces desde su piso. Van en la
  bolsa, 10 de cada uno por casilla.
- **Arma:** se elige quién la lleva, el material de la **hoja** (3) y el de la **empuñadura** (2), y se paga el
  trabajo en oro (sube con el mercado de armas). Sale un arma de su clase con esos materiales (se ven en el dibujo)
  y una rareza tirada, mejor con materiales buenos. Los únicos llevan su propia arma.
- **Armadura:** de un material (4): peto de cuero, armadura de hueso, cota de malla, coraza, loriga de plata y las
  fantásticas.
- **Desmontar** una pieza de la bolsa devuelve parte de sus materiales (más si es rara).
- En **modo automático** el grupo forja solo para quien va peor equipado si tiene materiales y oro de sobra.
- Sin componentes intermedios por ahora (hoja, placa…): se pasa directamente de material a pieza.

### De qué está hecha un arma (ya en el juego)

Un arma tiene **dos partes**, cada una de su material (`src/data/materials.ts`): la **hoja** (en la maza, la
**cabeza**) y la **empuñadura** (en la maza, el **mango**). Encima puede llevar un **encantamiento**. Todo se ve en
el dibujo: cada parte con los colores de su material, el encantamiento como un brillo en el filo
(`src/game/looks.ts`, con la máscara de partes que hace `tools/pixel/pack_heroes.py`).

| Hoja / cabeza | Daño | Durabilidad | Bueno contra |
|---|---|---|---|
| Hierro | ×0,92 | ×0,9 | — (barato y común) |
| Acero | ×1 | ×1 | acorazados ×1,15 |
| Plata | ×0,95 | ×0,85 | no muertos y espectros ×1,4 |
| Oro | ×0,85 | ×0,7 | espectros ×1,15; +15 % de oro de lo que mata |
| Obsidiana | ×1,18 | ×0,6 | bestias ×1,2; se mella contra acorazados (×0,75) |
| Cristal | ×1,05 | ×0,75 | criaturas arcanas ×1,35, espectros ×1,15 |

| Empuñadura / mango | Durabilidad | Manejo |
|---|---|---|
| Madera | ×1 | — |
| Cuero | ×1 | golpes un 5 % más seguidos |
| Hueso | ×0,9 | +4 % de crítico |
| Hierro | ×1,2 | golpes un 4 % más lentos |
| Oro | ×0,85 | +2 % de crítico, +5 % de oro |

| Encantamiento | Efecto |
|---|---|
| Fuego | ×1,1; más contra bestias, no muertos y el frío; la mitad contra el fuego |
| Hielo | ×1,05; retrasa el siguiente golpe del enemigo; bueno contra el fuego, malo contra el frío |
| Sangre | Cura un 12 % del daño hecho (no a no muertos, espectros ni constructos) |
| Veneno | ×1,2 contra bestias y humanos; nada contra lo que no tiene sangre |

**Materiales de fantasía** (raros; solo aparecen a partir de cierto piso, y cuanto más alto, más raros):

| Material | Parte | Desde el piso | Efecto |
|---|---|---|---|
| Mithril | hoja | 15 | ×1,12 de daño, ×1,4 de durabilidad; bueno contra no muertos y espectros |
| Adamantita | hoja | 25 | ×1,15 de daño, ×1,8 de durabilidad; parte corazas (×1,4) y constructos |
| Oricalco | hoja | 35 | ×1,2 de daño; arcanos ×1,3; +10 % de oro |
| Hierro estelar | hoja | 50 | ×1,28 de daño; espectros y arcanos |
| Colmillo de dragón | hoja | 70 | ×1,35 de daño; bestias y corazas; flojo contra el fuego |
| Madera élfica | empuñadura | 15 | golpes un 10 % más seguidos |
| Mithril | empuñadura | 25 | más durabilidad, algo más rápida y certera |
| Hueso de dragón | empuñadura | 60 | +8 % de crítico, más durabilidad |
| Rayo | encantamiento | 20 | contra corazas y constructos; aturde un poco |
| Luz | encantamiento | 20 | ×1,6 contra no muertos y espectros |
| Sombra | encantamiento | 30 | +6 % de crítico; bueno contra humanos, malo contra espectros |

En el panel de aspirantes, un arma con alguno de estos lleva la marca **✦ legendaria**.

Cada monstruo tiene su **naturaleza** (bestia, humano, no muerto, espectro, acorazado, constructo, fuego, frío,
arcano; puede tener dos) y los efectos se multiplican. Los aspirantes genéricos traen un arma de materiales al azar
(más encantamientos al subir); los únicos, la suya fija. El escudo del paladín es un dibujo de PixelLab sin máscara
de partes: de momento queda como está dibujado.

---

## 8. Interfaz (siempre en la barra de tareas)

**Vista mínima** (por defecto): una banda de 52 px de alto en la fila del dock, **de borde a borde de la pantalla**,
del mismo color que el dock, que queda encima en el centro: se ve como una sola barra.
- **Izquierda:** piso, oleada, oro, pociones, riesgo, efectos activos y acciones (Activo/Farmeo, Mapa, Ampliar);
  cuando hay una decisión, su título, su reloj y sus botones (con la probabilidad), y el borde se ilumina.
- **Derecha:** el combate. Un clic sobre él abre la vista completa.
- Cada lado deja libre el centro (se calcula con un ancho aproximado del dock, `COMPACT.dockSpan`).

**Vista completa:** la franja grande del combate anclada sobre el dock, y encima los paneles:

| Panel | Contenido |
|---|---|
| Grupo | Los 5 activos, equipo, habilidades, posiciones |
| Plantilla | Todos los reclutados; mover al grupo / despedir |
| Taberna | Candidatos para reclutar |
| Misiones | Tablón del piso y misiones activas |
| Inventario | Objetos y cofres |
| Torre | Mapa de pisos y zonas; viajar |
| Ajustes | Idioma, sonido, escala, vista mínima |

Icono en la bandeja del sistema: mostrar/ocultar · vista mínima/completa · salir.

Textos en **español** (inglés opcional más adelante).

---

## 9. Contenido original

- Nombres de pisos, ciudades y jefes: se escriben en `src/data/` (y, para los pisos sin escribir, se generan a
  partir del bioma).
- Aventureros reclutables: nombres generados (listas de nombres y apellidos propios).
- Arte: **fase 1** con figuras sencillas generadas por código; **desde la fase 2**, provisionalmente, los sprites
  de `taskbar-legion` (licencia PolyForm Noncommercial: uso personal no comercial, conservando su aviso en
  `CREDITOS.md`). Más adelante, arte propio.

---

## 10. Técnica

- **Tauri 2** (ventana de escritorio) + **TypeScript** + **Vite**; **Pixi.js** para la franja de combate;
  **React** para los paneles; **Zustand** para el estado de la interfaz.
- `src/sim/` y `src/data/`: **biblioteca pura** (sin Pixi, React ni Tauri), determinista, con RNG con semilla.
  Se prueba con **Vitest** en Node.
- `src/platform/`: todo lo de escritorio (ventana, dock, clics, bandeja), siempre detrás de `isTauri()`.
- Linux (GNOME + XWayland): región de entrada exacta para los clics, ventana tipo *dock* con espacio reservado,
  vista mínima en la fila del dock. Portado del trabajo hecho sobre `taskbar-legion`.
- Guardado en un archivo JSON en la carpeta de datos de la app, con versión de esquema.
- Seguridad: CSP estricta, permisos de sistema de archivos solo a la carpeta de la app, sin red.

---

## 11. Plan por fases

| Fase | Entregable | Se prueba con |
|---|---|---|
| **1. Esqueleto** | App Tauri que abre la franja en el dock (vista mínima y completa), bandeja, clics que pasan | La app abierta en el dock |
| **2. Motor** | Simulación determinista: grupo de 1–5 contra oleadas, XP, niveles, muerte permanente, retirada | Tests + franja con los sprites provisionales |
| **3. Torre y modos** | Pisos, zonas, laberinto, jefe de piso; modo farmeo y modo activo con decisiones | Tests + subir del piso 1 al 2 |
| **4. Reclutamiento** | Taberna, candidatos aleatorios, plantilla, rasgos | Paneles + tests de generación |
| **5. Misiones** | Tablón, tipos de misión, recompensas, misiones de historia | Paneles + tests |
| **6. Botín y fabricación** | Objetos, rarezas, afijos, cofres, tienda, materiales, herrería | Paneles + tests |
| **7. Guardado** | Guardar/cargar, progreso sin conexión | Cerrar y abrir |
| **8. Arte y sonido** | Pixel art propio por bioma, efectos | Capturas |
| **9. Equilibrio** | Curva de dificultad de los 100 pisos, simulador de progreso | Simulaciones |

---

## 12. Preguntas abiertas

1. ~~¿El modo farmeo es seguro?~~ **Decidido:** se puede morir; depende del riesgo (§4d).
2. ~~¿Qué se conserva al morir tu personaje?~~ **Decidido:** nada salvo el Monumento.
3. **¿El combate se pausa mientras espera una decisión?** Propuesta: sí, salvo decisiones con reloj.
4. ~~¿Cómo se crea tu personaje?~~ **Decidido, por fases.** Fase 1 (hecha): al empezar partida (y tras cada
   muerte) una pantalla pide **nombre**, **sexo**, **arma inicial** y **aspecto** (las variantes de color del dibujo
   de esa arma); se recuerda para la siguiente vez. Fase 2: **muñeco por capas** hecho con el equipo de PixelLab
   (`character_equipment`): un cuerpo base por sexo y capas aparte de pelo, ropa, calzado y arma, cada una animada,
   que el juego apila; se irán sumando opciones según las generaciones de cada día.
5. **Ritmo de los encuentros.** Ahora salen a menudo (≈ 15 % por oleada, mínimo 4 oleadas entre uno y otro: uno
   cada ~30 s) **solo para las pruebas**. Para la versión final, bajarlo (propuesta: ≈ 6 % y 8 oleadas: uno cada
   par de minutos) o hacerlo ajustable en Ajustes. Constantes: `ENCOUNTER_CHANCE` y `MIN_GAP` en
   `src/sim/encounters.ts`.
