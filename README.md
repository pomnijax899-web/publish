# MIAU… La Casa Ashgrove

Juego de terror 3D en primera persona, **web app** (Three.js + Vite), 1–8 jugadores (cooperativo P2P por WebRTC con código de sala).

Cuida de **Mishi**, la gatita de una casa semi-abandonada. Cumple sus encargos antes de que se desespere; el ruido, la luz en sus ojos y la tardanza la enfurecen: de dulce → inquieta → malvada (con voz grave) → **monstruo** de patas largas y cuatro filas de dientes.

- 6 capítulos, acertijos (reloj/cajón, caja fuerte, fusibles, libros, caja de música, tinta UV), llaves, notas, diario de pistas.
- Tareas obligatorias con "reloj de desesperación": leche (escondida), manta, cepillo, pelota de lana, agua.
- Escondites (armarios, baño, baúl…) con mecánica de contener la respiración.
- Sistema de ruido, lanzar objetos como distracción, linterna con batería y luz UV.
- Dificultades: Fácil / Normal / Pesadilla / Locura. Ajustes: calidad, sensibilidad, reducir destellos, subtítulos.
- Audio 100 % procedural (Web Audio) incluida la voz grave de Mishi (síntesis de formantes). Si existen `public/audio/voz/<clave>.mp3` se usan en su lugar.
- Dos finales: **apaciguar el ritual** o **huir**.

## Controles
WASD mover · Shift correr · C agacharse · E interactuar/esconderse · F linterna · U luz UV · Q lanzar objeto · Tab diario · Espacio contener respiración · Esc pausa. Móvil: joystick y botones en pantalla.

## Multijugador
El anfitrión crea la sala y comparte el código de 5 letras; el anfitrión simula a Mishi/monstruo (si cae, termina la partida). Usa el broker público de PeerJS y STUN; redes con NAT estricto pueden requerir TURN.

## Desarrollo
```
npm install
npm run dev      # servidor local
npm run build    # genera dist/ (publicable en cualquier hosting estático; se despliega solo a GitHub Pages con `.github/workflows/pages.yml`)
```

**Jugar:** https://pomnijax899-web.github.io/publish/
