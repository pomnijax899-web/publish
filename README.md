# MIAU… La Casa Ashgrove

Juego de terror 3D en primera persona (Three.js + Vite), 1–8 jugadores (cooperativo P2P por WebRTC con código de sala). Se juega en el navegador o como **app de Android (APK)**.

- **Jugar en la web:** https://pomnijax899-web.github.io/publish/
- **Descargar para Android:** https://pomnijax899-web.github.io/publish/descargas/MIAU-Ashgrove.apk (también en la sección *Releases* del repositorio)

Cuida de **Mishi**, la gatita de una casa semi-abandonada. Cumple sus encargos antes de que se desespere; el ruido, la luz en sus ojos y la tardanza la enfurecen: de dulce → inquieta → malvada (con voz grave) → **monstruo** de patas largas y filas de dientes.

## Qué hay
- 6 capítulos, acertijos (reloj/cajón, caja fuerte, fusibles, libros, caja de música, tinta UV), llaves, notas y diario de pistas.
- Tareas obligatorias con "reloj de desesperación": leche (escondida), manta, cepillo, pelota de lana, agua.
- Escondites (armarios, baño, baúl…) con mecánica de contener la respiración.
- **Estamina** al correr (si te agotas jadeas y te oye), **luz UV que aturde al monstruo** 2,5 s (recarga 25 s), lanzar objetos como distracción, linterna con batería.
- **Sustos**: al atraparte la cámara gira hacia su cara mientras se abalanza; puertas que se cierran solas, bombillas que revientan, susurros a tu espalda.
- **Transformación animada**: la gata se estira y se rompe mientras el monstruo brota.
- **Tormenta**: relámpagos que iluminan las ventanas, truenos, lluvia en el jardín; polvo en el aire, velas, araña de luces, telarañas, rastros que aparecen con el enojo; mano con linterna en primera persona.
- **Audio real generado con ElevenLabs**: voz grave de Mishi (28 frases), gritos de dolor y de muerte de los personajes (hombre/mujer, se oyen en multijugador), rugidos, chillidos, maullidos, bufidos, truenos, lluvia, portazos… (la síntesis Web Audio queda como respaldo).
- Dificultades: Fácil / Normal / Pesadilla / Locura. Dos finales: **apaciguar con el ritual** o **huir**.

## Novedades v4
- **Todo se puede registrar**: unos 30 muebles se abren con animación (vitrinas, cómodas, cajoneras, mesitas, armarios, baúles, cajas, el horno…), con crujido de bisagra, cajones que se deslizan y golpe al cerrar. Los armarios-escondite abren sus puertas al entrar y salir, y cuando el monstruo los registra.
- **Botín al azar en cada partida** (igual para todos los jugadores de la sala): pilas, **vendas** (curan 1 de vida), canicas para lanzar, notas y algún susto. Las pistas de la historia siguen en su sitio.
- **Escalera real al ático**: se acabó la escalera de mano que teletransportaba. Hay una escalera plegable de verdad por la trampilla abierta, se sube y se baja andando, Mishi y el monstruo también la usan, y desde arriba se ve la planta de abajo por el hueco. Las tres escaleras se revisaron para no atascarse ni dar saltitos al bajar, también con pocos fps.
- **Físicas reales** (cannon-es): jarrones, botellas, libros, latas, platos, ollas, cajas y sillas caen, ruedan y se empujan al pasar. El monstruo los derriba. La cerámica y el vidrio se rompen en pedazos con un golpe fuerte.
- **Distraer a Mishi**: toma un jarrón, lánzalo lejos y el ruido la atrae. Irá a olfatear y dejará de perseguirte un rato. Si lo repites muy seguido, le hace menos caso; si te ve lanzarlo o le cae cerca, se enoja. El monstruo va a investigar los ruidos.
- **Sonidos nuevos con ElevenLabs**: bisagras, cajones, tapas, roturas de cerámica y vidrio, golpes, sillas que caen, latas, ratas.
- **Calidad automática según la GPU del móvil**: Mali-G7xx/Immortalis, Adreno 7xx, Xclipse y Apple van a Alta con resolución dinámica; si en los primeros segundos no aguanta, baja un nivel solo. Lo que elijas a mano en Ajustes se respeta.

## Realismo (v3)
- **Muebles y objetos reales escaneados/modelados** (Poly Haven, CC0): sillas, mesas, sofás, camas, armarios, cómodas, estanterías, cocina eléctrica, relojes de pie y de repisa, candelabros, lámparas de aceite, arañas de luces, baúl, rueca, espejos, marcos, jarrones… colocados habitación por habitación.
- **Superficies PBR** (color + normal + rugosidad/AO): tarimas y parqué gastados, papel pintado, zócalos, piedra, ladrillo, tierra, tejas.
- **Objetos de la historia detallados**: pilas cilíndricas con polo y etiqueta, botella de leche de vidrio, sacos de arpillera arrugados con cordel, cajón, caja fuerte, caja de música, libros, llaves, pala…
- Cuadros al óleo pintados por código (la gata, la dama, el mar, la casa, flores) con pinceladas, barniz y craquelado.
- Mano en primera persona con dedos articulados que rodean una linterna metálica con bisel cromado.
- Tres niveles de recursos según la calidad: **Alta** (texturas 1K), **Media** (512) y **Baja/móviles** (256, mallas simplificadas). Pesa más que la v2 (~75 MB de recursos), a cambio de mucho más detalle.
- Créditos de modelos y texturas en `public/CREDITOS.txt`. Para regenerarlos: `scripts/assets.mjs`.

## Rendimiento (objetivo 60 fps)
- Geometría estática fusionada por material **y por planta**; la cámara solo dibuja la planta en la que estás (y la de al lado si estás junto a una escalera o la trampilla), con distancia de dibujo dinámica.
- Puertas y objetos móviles "horneados" en pocas mallas; luces de lámpara elegidas por cercanía y línea de visión; sombras solo con la linterna encendida.
- Perfiles de calidad: **Baja** (móviles: materiales Lambert, sin sombras, 2 luces), **Media**, **Alta** (sombras 1024, relieve, filtros).
- **Resolución dinámica**: baja la resolución interna si no llega a ~60 fps y la sube cuando sobra.
- Rejilla espacial para colisiones, HUD que solo se redibuja cuando cambia, grano de película por GPU.
- Los fps reales dependen del dispositivo; con "Mostrar fps" en Ajustes se ven en pantalla.

## Controles
**PC:** WASD mover · Shift correr · C agacharse · E interactuar / abrir y cerrar muebles / tomar y soltar objetos / esconderse · F linterna · U luz UV · Q lanzar lo que llevas en la mano (mantén para cargar más fuerza; sin nada en la mano lanza una piedra) · H usar venda · Tab diario · Espacio contener respiración · Esc pausa.

**Móvil / APK:** pulgar izquierdo en cualquier parte de la mitad izquierda = joystick (al tope = correr), arrastrar a la derecha = mirar, botón grande ✋ = la acción disponible (abrir, tomar, soltar; mantener para levantar a un compañero o el ritual), botón 🎯 lanzar (mantenlo para cargar y suéltalo para lanzar), 🩹 venda (aparece cuando estás herido), botones de agacharse, correr, linterna, UV, diario y pausa. Pantalla completa y horizontal automáticas; vibración al recibir daño.

## Multijugador
El anfitrión crea la sala y comparte el código de 5 letras; el anfitrión simula a Mishi/monstruo (si se va, termina la partida). Usa el broker público de PeerJS y STUN; redes con NAT estricto pueden requerir TURN. La web y la APK pueden jugar juntas.

## Desarrollo
Requiere Node 24+ (la CLI de Capacitor lo exige).
```
npm install
npm run dev       # servidor local
npm run build     # genera dist/
npm run android   # compila la APK (necesita JDK 21 y Android SDK 37) → android/app/build/outputs/apk/release/
```
`.github/workflows/pages.yml` compila la web y la APK en cada push; en `main` publica la web en GitHub Pages (con la APK en `descargas/`) y crea la Release `apk`.

La APK se firma con `android/app/miau.keystore` (contraseña `ashgrove-miau`): es una clave **pública**, pensada solo para instalar fuera de Google Play y que cada versión nueva se instale encima de la anterior. Para publicar en una tienda, usa tu propia clave con las variables `MIAU_KEYSTORE`, `MIAU_KEYSTORE_PASSWORD`, `MIAU_KEY_ALIAS` y `MIAU_KEY_PASSWORD`.
