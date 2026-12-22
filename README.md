# VoxelCraft

Juego de bloques en 3D para el navegador, inspirado en la jugabilidad de Minecraft y hecho desde cero con JavaScript y Three.js.
Todas las texturas, iconos, modelos y sonidos se generan por código. No se usa ningún asset original.

## Cómo jugar

Hay que servir la carpeta por HTTP, porque los módulos ES no cargan desde `file://`:

```bash
python3 -m http.server 8000
# abre http://localhost:8000
```

## Controles

| Tecla | Acción |
|---|---|
| WASD | Moverse |
| Espacio | Saltar / nadar (doble toque en creativo: volar) |
| Shift | Agacharse (no te caes de los bordes) / bajar volando |
| Ctrl o doble W | Correr |
| Clic izquierdo | Romper bloque / atacar |
| Clic derecho | Colocar / usar / comer / tensar arco / interactuar |
| Rueda o 1-9 | Cambiar de objeto en la barra |
| Clic central | Seleccionar el bloque apuntado |
| E | Inventario |
| Q (Ctrl+Q) | Soltar objeto (toda la pila) |
| T o `/` | Chat y comandos |
| F1 / F2 / F3 / F5 | Ocultar HUD / captura de pantalla / depuración / tercera persona |
| Esc | Pausa |

### Móvil y tablet

Se detecta automáticamente en pantallas táctiles. Si no aparecen los controles, abre la página con `?touch=1` al final de la URL para forzarlos (`?touch=0` los desactiva). Juega en horizontal; al entrar a un mundo intenta ponerse en pantalla completa.

| Gesto / botón | Acción |
|---|---|
| Joystick (izquierda) | Moverse (empuja al máximo hacia delante para correr) |
| Arrastrar en la pantalla | Mirar |
| Toque corto | Usar / colocar / golpear al mob apuntado |
| Mantener pulsado | Romper bloques (o comer / tensar el arco si lo llevas en la mano) |
| ▲ | Saltar (doble toque en creativo: volar; mantener volando: subir) |
| ● | Agacharse (activa/desactiva; volando: bajar) |
| Barra inferior | Tocar un hueco para seleccionarlo |
| II · T · F5 · Q · E | Pausa · chat · cámara · soltar · inventario |

En el inventario táctil: toque para coger o dejar, mantener para la mitad o de uno en uno, el botón "Mover rápido" hace de Shift y "Cerrar" sale.

En el inventario: clic izquierdo para coger o dejar, clic derecho para la mitad o de uno en uno, Shift+clic para mover rápido y 1-9 para intercambiar con la barra.

## Contenido

- **Modos**: supervivencia, creativo, extremo (una sola vida) y espectador.
- **Mundo**: terreno infinito por chunks con más de 35 biomas (llanura, bosque, abedules, taiga, desierto, nieve, montañas, jungla, sabana, pantano, océano y playa). También hay cuevas, lava profunda, menas (carbón, hierro, cobre, oro, redstone, lapislázuli, diamante, esmeralda), árboles de 5 tipos, flores, cactus, caña de azúcar y calabazas. Incluye una fortaleza con el portal del End.
- **Dimensiones**:
  - **Nether**: portal de obsidiana encendido con mechero. Tiene océano de lava, piedra luminosa, cuarzo, arena de almas, escombros ancestrales y puentes de fortaleza.
  - **End**: se llega con 12 ojos de ender en el marco del portal. Tiene isla, pilares de obsidiana, cristales, el dragón (jefe con barra de vida) y portal de salida.
- **Iluminación**: luz del cielo y de bloques que se propaga (antorchas, lava, piedra luminosa...), oclusión ambiental, ciclo día/noche con sol, luna, estrellas y nubes, y niebla.
- **Supervivencia**: vida, hambre y saturación, regeneración, ahogamiento, daño por caída, lava, fuego y cactus. También armadura con durabilidad, experiencia y niveles, muerte con pantalla de reaparición, camas (dormir y punto de reaparición) y tótem.
- **Bloques e ítems**: más de 900. Incluye herramientas de 6 materiales con niveles de minado y velocidades, armaduras de 6 materiales, comida, arco y flechas, cubos (agua, lava, leche), bolas de nieve, huevos, perlas de ender, tijeras, azada y polvo de hueso.
- **Crafteo**: cuadrícula 2x2 y mesa 3x3 con recetas con forma, sin forma y reflejadas. Además, horno con combustible y experiencia, cofres, comercio con aldeanos e inventario creativo con pestañas y búsqueda.
- **Mobs** (19 tipos, con IA):
  - **Pasivos**: cerdo, vaca, oveja (esquilar y lana de colores), gallina (pone huevos), lobo (domesticable) y caballo.
  - **Neutrales**: aldeano y gólem de hierro (se construye).
  - **Hostiles**: zombi, esqueleto, creeper, araña, enderman, bruja, slime, ghast, blaze, necrófago de ceniza y dragón.
  - **Comportamiento**: reproducción con comida, crías, pánico, ardor al sol, explosiones, disparos y teletransporte.
- **Físicas**: agua y lava que fluyen, fuentes infinitas, obsidiana y roca al mezclarse, arena y grava que caen, TNT encadenable, fuego que se propaga, cultivos (trigo, zanahoria, patata) con tierra húmeda, y crecimiento de árboles y césped.
- **Interfaz**: menús, lista de mundos, creación con semilla, opciones (FOV, distancia de renderizado, sensibilidad, volumen, escala de interfaz, dificultad), chat, logros y estadísticas.
- **Guardado**: los mundos se guardan automáticamente en `localStorage`. Solo se guardan los chunks modificados.

## Novedades

- **Shaders** (Opciones → Shaders: No / Bajos / Altos / Ultra): ver la sección siguiente.
- **Gráficos Rápidos/Detallados** (hojas con o sin caras interiores).
- **Clima**: lluvia, nieve en biomas fríos y tormentas con relámpagos; la lluvia no atraviesa techos y apaga el ardor de los zombis. Comando `/weather clear|rain|thunder`.
- **Aldeas** con casas, pozo, caminos, granjas, faroles, aldeanos y gólem de hierro (`/locate village`).
- **Mazmorras** subterráneas con generador de monstruos y cofres con botín.
- **Orbes de experiencia** al matar mobs o picar menas.
- **Bloques nuevos**: losas (dos losas forman un bloque), escaleras (también invertidas), vallas que se conectan, paneles de cristal, barrotes de hierro, farol, camino de tierra, antorchas en la pared, puertas de dos bloques que se abren y camas de dos bloques.
- Texturas animadas de agua, lava y portal; cielo con degradado.

## Contenido añadido en la gran ampliación

- **Encantamientos**: mesa de encantamientos (con estanterías), 26 encantamientos con efecto real, libros encantados, yunque (reparar, combinar, renombrar), afiladora y mesa de herrería (mejora a netherita).
- **Pociones y efectos**: soporte para pociones con todo el árbol de recetas (rara, prolongada, potenciada, corrupta, arrojadiza), caldero, frascos de experiencia y más de 20 efectos de estado visibles en el HUD.
- **Aldeanos**: 13 profesiones con su bloque de trabajo, 5 niveles con comercios nuevos, existencias que se reponen, precios con demanda y reputación (descuentos o precios altos), zombis aldeanos que se pueden curar.
- **Redstone**: polvo (0-15), antorchas inversoras, palancas, botones, placas de presión, repetidores, comparadores, lámparas, pistones normales y pegajosos, observadores, dispensadores, soltadores, tolvas, bloques musicales, sensor de luz, diana, puertas de hierro y dinamita activable.
- **Vehículos y más**: barcas, vagonetas con raíles (propulsores, detectores, activadores), montar caballos y cerdos, élitros con cohetes y caña de pescar con botín.
- **Mundo**: bosque oscuro, cerezos, campos de hongos, badlands, manglar, picos de hielo, océanos cálido y helado; en el Nether, bosques carmesí y distorsionado, valle de almas y deltas de basalto; pizarra profunda y geodas de amatista.
- **Estructuras**: templos del desierto y la jungla, iglús, cabañas de bruja, barcos hundidos, portales en ruinas, torres de bandidos, minas abandonadas, bastiones, fortalezas ampliadas y ciudades del End con élitros.
- **Mobs**: zorros, conejos, gatos, loros, pandas, abejas, cabras, ranas, tortugas, osos polares, llamas, calamares, peces y delfines; variantes de zombi y esqueleto; y criaturas de diseño propio: espectro nocturno, bandidos, anguila abisal, centinela de púrpur, trasgo de ceniza (trueque de oro), jabalí infernal, zancudo de lava, esqueleto calcinado y el jefe **Coloso de ceniza** (arena de almas en T + 3 cráneos calcinados).

## Shaders con trazado de rayos

En ordenador vienen en **Altos**; en móvil, apagados. Se cambian en Opciones.

- **Trazado de rayos** (Altos y Ultra): los rayos recorren una copia 3D de los bloques cercanos en la GPU. Dan luz global (la luz rebota y tiñe lo que hay al lado, y el magma o la piedra luminosa iluminan de verdad) y reflejos exactos en agua, metales, cristal, piedra pulida y charcos.
- **Rayos de sol volumétricos**: la luz se cuela entre las hojas, las nubes y bajo el agua.
- **Nubes volumétricas** con la silueta de bloques de siempre, que proyectan sombra y se cierran cuando llueve.
- **Agua**: olas, refracción, absorción por profundidad, espuma en la orilla, cáusticas y visión correcta desde debajo de la superficie.
- **Materiales**: las texturas se repintan en alta resolución con relieve, brillo y metalicidad según el material; hojas translúcidas y suelo mojado con charcos.
- Atmósfera física, sombras suaves, estrellas y Vía Láctea, adaptación del ojo a la oscuridad y bloom.
- **Resolución dinámica**: si el equipo va justo, baja primero la resolución interna y luego la calidad.

## Mundo profundo

Los mundos nuevos van de Y -64 a 191, con el mar en Y 62. Los mundos guardados antes conservan su relieve y ganan profundidad en las zonas sin modificar.

- **Terreno**: cordilleras, laderas y arboledas nevadas, prados, ríos, costas rocosas, océanos profundos, taigas y abedulares ancestrales, jungla de bambú y más.
- **Subsuelo**: cavernas enormes, túneles, barrancos, acuíferos, pizarra profunda y menas repartidas por altura.
- **Biomas de cueva**: cuevas frondosas, cuevas de espeleotemas y la oscuridad profunda.
- **Bloques nuevos**: familias completas de madera, muros, trampillas, puertas y botones, cobre que se oxida, toba, hormigón, terracota esmaltada, velas, corales, plantas dobles, discos y tocadiscos, faro, cofre de ender, caja de shulker, hoguera, etc.
- **Ítems nuevos**: tridente, ballesta, escudo, maza, carga de viento, catalejo, brújula de recuperación y huevos de todos los mobs, entre otros.

## Más detalle visual

- **Fuego animado**: llamas pixeladas que se mueven solas (calculadas en el shader), cuatro láminas por bloque, fuego azul de almas sobre arena y tierra de almas, humo y chispas. Los mobs que arden muestran llamas encima, y si ardes tú aparecen llamas en los bordes de la pantalla.
- **Nubes 3D**: nubes de bloques con volumen que se desplazan despacio, con caras sombreadas y que se ven desde abajo, desde dentro y desde encima. Se oscurecen de noche y con lluvia.
- **Cielo**: luna con 8 fases (una por noche), estrellas de distintos tamaños y colores que titilan, halo alrededor del sol y rayos visibles con ramificaciones durante las tormentas.
- **Partículas ambientales**: llama y humo en antorchas, chispas que saltan de la lava, hornos encendidos que echan humo, partículas de portal, vara del End, obsidiana llorosa, generadores, glifos que vuelan de las estanterías a la mesa de encantar, gotas bajo bloques con agua o lava encima, hojas que caen (pétalos rosas en los cerezos), espuma al pie de las cascadas, esporas en los campos de hongos, sculk y amatista.
- **Ambiente por bioma**: esporas rojas o turquesas en los bosques del Nether, ceniza en el valle de almas y en los deltas de basalto, niebla de color distinto en cada bioma del Nether, partículas flotando bajo el agua y luciérnagas de noche en pantanos, manglares y bosques oscuros.
- **Efectos del jugador**: polvo al correr y al aterrizar, esquirlas al picar un bloque, estrellas en los golpes críticos y encantados, burbujas al bucear, salpicaduras al caer al agua, salpicaduras de lluvia en el suelo, nube blanca al morir un mob y la cámara se inclina al recibir daño.
- **Detalles de los mobs**: sombra redonda bajo mobs y objetos (sin shaders), ojos brillantes en arañas y endermen.
- **Bloques que brillan**: el magma, la obsidiana llorosa, la piedra luminosa, el brillongo y el sculk laten suavemente. Con shaders, la luz de las antorchas parpadea.
- En Opciones: **Nubes** (3D / NO) y **Partículas** (Todas / Mínimas).

## Comandos (requieren trucos activados)

`/gamemode`, `/time set`, `/weather`, `/tp`, `/give`, `/summon`, `/kill`, `/xp`, `/difficulty`, `/spawnpoint`, `/locate [village]`, `/setblock`, `/clear`, `/heal`, `/dimension`, `/gamerule keepInventory true`, `/seed`, `/help`

## Estructura

```
index.html, style.css
lib/three.module.min.js   Three.js r160 (MIT)
src/main.js       bucle de juego, menús, reglas, portales, explosiones, spawneo, guardado
src/world.js      chunks, luz, mallado, fluidos, ticks aleatorios
src/shaders.js    aspecto clásico del mundo y fuego animado
src/gfx.js        motor de los shaders: pasadas, vóxeles, sombras, post-procesado
src/gfxmat.js     materiales (terreno, agua, cristal, mobs) y texturas en alta resolución
src/gfxglsl.js    librería GLSL: trazado de rayos, nubes, agua, atmósfera
src/clouds.js     nubes 3D de bloques
src/ambient.js    partículas ambientales y efectos del jugador
src/shapes.js     formas de losas, escaleras, vallas, puertas...
src/worldgen.js   generación del Overworld, el Nether y el End
src/terrain.js    relieve, cuevas, menas y vegetación de los mundos nuevos
src/registry.js   bloques, ítems, recetas, fundición
src/content.js    bloques, ítems y recetas de la ampliación
src/blocklogic.js plantas, oxidación, puertas, hogueras, tocadiscos...
src/textures.js, src/textures2.js   texturas procedurales (atlas + sprites)
src/player.js     jugador: movimiento, supervivencia, minado, uso de ítems
src/entities.js   mobs e IA, ítems, proyectiles, TNT, bloques que caen
src/models.js     modelos de cajas de los mobs
src/ui.js, src/icons.js   HUD y GUIs
src/audio.js      efectos de sonido sintetizados
```

Proyecto personal de aprendizaje, sin relación con Mojang ni Microsoft.
