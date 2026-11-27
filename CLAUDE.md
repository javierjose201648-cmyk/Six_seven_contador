# Contador 67 (Six Seven)

App web que usa la webcam para detectar a **una sola persona** de pie y contar cuántos "six seven" (gesto 6-7) hace, con un contador arriba de su cabeza.

Sobre ese contador se construye un **juego en línea**: cuentas, amigos y batallas de 60 s entre dos jugadores, cada uno con su laptop y su cámara (D20). El modo de una persona se conserva como **Práctica**.

Lee estos documentos antes de implementar algo:
- `docs/SPEC.md`: reglas funcionales del conteo (qué debe hacer). Es la fuente de verdad.
- `docs/ARCHITECTURE.md`: capas, módulos, tipos de datos y parámetros iniciales del conteo.
- `docs/plans/`: planes del juego en línea (cuentas, amigos, tiempo real, batallas, interfaces, seguridad, despliegue). Empieza por `00-vision-general.md`.
- `docs/DECISIONS.md`: por qué se eligió cada cosa. No reabras estas decisiones sin preguntar.
- `docs/ROADMAP.md`: fases y criterios de aceptación. **Trabaja solo en la fase actual.** Para las fases del juego en línea (4 en adelante), sigue la sección "Cómo trabajar una fase en línea" del ROADMAP.

## Stack
- **TypeScript (strict) + Vite**, sin framework de UI (nada de React/Vue por ahora).
- **@mediapipe/tasks-vision → Pose Landmarker** (modelo `full`, delegate `GPU`, `runningMode: VIDEO`, `numPoses: 1`).
- **Canvas 2D** para video, esqueleto, contador y mensajes.
- **Vitest** para la lógica pura.
- **Modo en línea (D20):** Vercel (página + API en Vercel Functions con Hono) y Supabase (Postgres, Auth, Realtime), los dos en plan gratuito. Drizzle ORM y Zod. La detección y el conteo siguen corriendo en el navegador; el video nunca sale de la laptop.
- Navegadores de referencia: Chrome y Edge de escritorio.

## Hardware objetivo (no lo olvides al optimizar)
- Laptop con AMD Ryzen 7 7735U, GPU integrada Radeon (sin NVIDIA/CUDA), 16 GB RAM.
- Webcam **1280x720 a 30 fps**. La cámara, no la CPU, es el cuello de botella: el desenfoque de movimiento y la posible caída a 15 fps con poca luz son riesgos reales. Siempre muestra los fps medidos.

## Comandos
- `npm run dev`: servidor de desarrollo.
- `npm run dev:api`: la API en el puerto 3000 (necesita `.env.local`; ver `.env.example`).
- `npm run build`: build de producción.
- `npm test`: Vitest.
- `npm run typecheck`: `tsc --noEmit`.
- `npm run check:realtime`: comprueba las reglas de los canales contra el Supabase de desarrollo (crea y borra usuarios de prueba).
- `npm run check:security`: comprueba contra el Supabase de desarrollo que la clave pública no puede leer ni escribir tablas ni crear cuentas (crea y borra usuarios de prueba).

## Teclas
- `D`: panel debug. `R`: grabar / descargar el JSON de puntos. Barra espaciadora: contador a 0 (en una batalla no hace nada).

## Reglas de trabajo
- **La lógica es pura:** `src/core/**` no puede importar nada del DOM, de MediaPipe ni de la cámara. Recibe datos normalizados y devuelve estado. Todo lo de `core` lleva pruebas.
- **MediaPipe solo se toca en el adaptador** (`src/detection/`). El resto del código usa el tipo propio `Person` (ver ARCHITECTURE).
- **Todos los umbrales y tiempos viven en `src/config.ts`.** Nada de números mágicos en la lógica. Las reglas de la partida, que comparten cliente y servidor, viven en `shared/gameRules.ts` y `src/config.ts` las reexporta; los límites del servidor, en `server/config.ts`.
- **El tiempo siempre viene como parámetro** (timestamp del cuadro). Nunca uses `Date.now()` dentro de `core`, para que las pruebas sean deterministas.
- Código e identificadores en **inglés**; textos visibles al usuario en **español**.
- El modelo `.task` y los archivos WASM de MediaPipe se sirven desde `public/`, nunca desde un CDN (Práctica debe funcionar sin internet con `npm run dev`).
- **Lo que decide en el juego en línea también es puro:** partida, cola, invitaciones y amistades viven en `shared/`, reciben el tiempo como parámetro y llevan pruebas. `server/` solo carga, llama a esa lógica, guarda y avisa.
- **Claves secretas** (`SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`) solo en el servidor: nunca con prefijo `VITE_` ni en el repositorio.
- Antes de dar algo por terminado: `npm run typecheck` y `npm test` en verde.
- Si una regla de `SPEC.md` es ambigua o choca con la realidad (rendimiento, precisión), **pregunta antes de inventar comportamiento**.

## Fuera de alcance (no implementar)
- Más de una persona por cámara (D18).
- Reconocimiento de gestos estáticos (puño, palma, etc.).
- Reconocimiento facial / reidentificación de personas.
- Sonido, leaderboard global (ver ROADMAP, "Después").
- Ver la cámara del rival: pendiente, ver `docs/plans/10-camara-del-rival.md`.
