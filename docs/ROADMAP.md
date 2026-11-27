# Roadmap — Contador 67

Trabaja **una fase a la vez**. Una fase termina cuando cumple todos sus criterios de aceptación, con `npm run typecheck` y `npm test` en verde.

> **2026-11-26:** el proyecto pasó de 2 jugadores a **una sola persona** (D18). Las Fases 3 y 4 originales (dos jugadores por lado; estados del juego) quedan anuladas y las reemplaza la nueva Fase 3. Los criterios que dependían de una segunda persona quedan anulados.

## Fase 0 — Prueba técnica de cámara y detector ✅
**Objetivo:** confirmar que el hardware y la cámara aguantan antes de escribir lógica.
- Proyecto Vite + TypeScript strict + Vitest y los scripts de `CLAUDE.md`.
- Modelos y WASM de MediaPipe en `public/mediapipe/`.
- Cámara en espejo, esqueletos, medidores de fps de la cámara y de la inferencia siempre visibles.
- Tecla `D` para el debug y tecla `R` para grabar o descargar el JSON de puntos.

**Criterios de aceptación**
- ~~Con 2 personas a 2–3 m, ambos esqueletos se ven estables.~~ Anulado por D18.
- [x] Los fps de la inferencia son ≥ 30 con el modelo `full`.
  - Resultado: con `numPoses: 3`, 40–60 fps con la cámara real y ~38 simulando 2–3 personas. Con `numPoses: 1` (D18), ~55 fps. Hay caídas cuando la ventana del navegador queda en segundo plano o con el plan de energía "Equilibrado"; ocurren igual con `lite`.
- [x] Los fps de la cámara se miden y se muestran, y aparece el aviso si bajan de 25.
- [x] Funciona sin conexión a internet.
- [x] Se puede grabar y descargar un JSON válido.

## Fase 1 — Conteo de 1 persona ✅
- `geometry`, `cycleCounter` y `config`.
- Contador en pantalla, con el valor de `d` y la fase en el debug.

**Criterios de aceptación**
- [x] Todas las pruebas sintéticas del conteo pasan (ver ARCHITECTURE §9).
- [x] Con los fixtures reales, el conteo queda dentro de ±1 de lo contado a mano en series de 20 ciclos a velocidad normal.
  - Resultado: normal 1, normal 2 y rápida dan 20; lenta da 19. La muy rápida da 30 contra 26 contados a mano; la señal muestra 30 ciclos regulares, así que el conteo a mano está pendiente de revisar.
- [x] Brazos rectos y estiramientos dan 0.

## Fase 2 — Elegibilidad ✅
- `dedupe` (D14) y `eligibility` (con margen de cuadros).
- El debug muestra el motivo de no elegibilidad.

**Criterios de aceptación**
- [x] ~~Una persona de espaldas o de perfil no cuenta.~~ Cambiado por decisión del dueño: girada de tres cuartos sí cuenta (D16); de espaldas cuenta casi nada (D17).
- [x] Si a la persona se le salen las caderas o la cara de cuadro, no cuenta. Grabaciones: sale-cadera 21 de 22, sale-cara 20 de 20, sale-medio-ciclo 7.
- ~~Una persona al fondo se ignora.~~ Anulado por D18 (no habrá personas detrás).
- [x] Perder la elegibilidad a mitad del ciclo descarta el ciclo parcial y conserva el contador.

## Fase 3 — Una persona: reinicio y mensajes
- `numPoses: 1`, sin línea central (D18).
- `session`: reinicio automático a los 5 s sin nadie y manual con la barra espaciadora (D19).
- Mensajes guía según SPEC §6.

**Criterios de aceptación**
- [x] Pruebas de `session` y de mensajes en verde: 4.8 s sin nadie conserva la cuenta; 5 s la pone en 0 una sola vez; la siguiente persona empieza en 0; una persona no elegible no dispara el reinicio; la barra espaciadora pone 0 y se sigue contando.
- [ ] Prueba manual: salir 3 s y regresar conserva la cuenta; salir 6 s la pone en 0.
- [ ] Prueba manual: la barra espaciadora pone el contador en 0.
- [ ] Prueba manual: sin nadie aparece "Colócate frente a la cámara"; al acercarse hasta perder la cadera aparece "Aléjate un poco: no se ve tu cadera".
- [ ] Regrabar `espalda` con `numPoses: 1` para conocer los conteos falsos reales (D17).

---

# Juego en línea (D20)

> **2026-11-26:** sobre el contador se construye un juego en línea de dos jugadores con Vercel + Supabase. Los planes detallados están en `docs/plans/`; cada fase dice cuáles leer. El modo de una persona se conserva como **Práctica** y no debe cambiar de comportamiento.

Además de `npm run typecheck` y `npm test` en verde, **cada fase en línea termina desplegada en Vercel** y con la lista de chequeo manual del Plan 09 §5 en dos navegadores o dos laptops.

Cada fase se puede trabajar en un chat aparte. Mensaje sugerido para abrirlo:
> Implementa la Fase N según los planes que indica `docs/ROADMAP.md`. Lee primero `CLAUDE.md` y `docs/plans/00-vision-general.md`. Solo esta fase.

## Fase 4 — Base en línea: Vercel, Supabase y cuentas
**Planes:** 09 (despliegue y pruebas), 01 (cuentas), 07 (pantallas de la Fase 4).
- Proyectos de Supabase (desarrollo y producción) y de Vercel conectado al repositorio.
- `api/index.ts` + `server/app.ts` (Hono), `vercel.json`, `npm run dev:api` y proxy de Vite.
- `shared/username.ts`, tabla `profiles`, registro, login y logout con usuario y contraseña (D21).
- Pruebas de la API con PGlite.
- Pantallas: router, Bienvenida, Registro, Entrar, Inicio básico, Perfil, Práctica.

**Criterios de aceptación**
- [x] La URL de Vercel abre Práctica con HTTPS y cámara, y cuenta igual que en local.
  - Resultado (2026-11-27): probado por el dueño en https://six-seven-contador.vercel.app.
- [x] `GET /api/health` responde en producción.
- [x] Me registro como `Pepe_67`; `pepe_67` da "Ese nombre ya está ocupado".
- [x] Recargo y sigo con sesión; al cerrarla, ya no.
- [x] Con la clave pública, desde la consola, no se puede escribir en `profiles` (RLS).
  - Resultado: en producción, RLS activado y 0 políticas (consultado en la base de datos). La prueba desde la consola era del dueño, dentro de su lista de pruebas.
- [x] Ninguna clave secreta en el repositorio ni en `dist/`.
- [x] `npm test` pasa sin internet.
  - Resultado: 140 pasan y 1 se omite con conexiones, DNS y `fetch` bloqueados.

## Fase 5 — Tiempo real y reloj
**Planes:** 03 (conexión en línea), 07 (`connectionBanner`, punto de en línea).
- Canales privados de Supabase Realtime: `user:<id>`, `lobby` (presencia), `match:<id>`, con sus reglas de acceso.
- `server/realtime/notify.ts`, `GET /api/time`, `shared/clockSync.ts`.
- Reconexión y recuperar el estado por la API al volver.

**Criterios de aceptación**
- [ ] No puedo escuchar canales ajenos ni publicar en `user:<id>` desde la consola.
- [ ] Con el reloj de Windows adelantado 1 minuto, el desfase calculado sale correcto (±50 ms).
- [ ] Apago el wifi 5 s: al volver, la app se pone al día sola.
- [ ] Otro usuario me ve en línea al entrar y fuera de línea pocos segundos después de cerrar la pestaña.

## Fase 6 — Batallas
**Planes:** 04 (batallas), 06 (cliente de juego), 07 (Revisión de cámara, Batalla, Resultados), 08 (`scoreValidator`).
- `shared/gameRules.ts`, `shared/matchMachine.ts`, `shared/matchResult.ts`, `shared/scoreValidator.ts`.
- Tabla `matches`, rutas de la partida con bloqueo de fila y plazos.
- `stepSession` con `autoReset: false`, `src/core/match.ts`, `scoreReporter.ts`, `gameLoop.ts`, `cameraService.ts`, `battleController.ts`, `battleHud.ts`.
- Abandono según D23: la partida sigue para el que se queda y quien abandona nunca gana.
- Partida forzada solo en desarrollo (`POST /api/dev/match`) para probar sin cola ni amigos.

**Criterios de aceptación**
- [ ] En dos laptops, el 3-2-1 y el "¡YA!" salen al mismo tiempo a simple vista.
- [ ] El conteo del rival se ve con menos de 1 s de retraso; a los 60 s los dos ven el mismo resultado.
- [ ] Six sevens hechos durante el 3-2-1 o después del final no cuentan.
- [ ] 15 contra 15 es empate y los dos suman un empate.
- [ ] Recargar a media partida vuelve a la partida con mi conteo.
- [ ] El rival abandona con 12: me sale el aviso, sigo hasta los 60 s; con 13 o más gano, con 12 o menos empate.
- [ ] Práctica funciona igual que antes y los fps de inferencia en partida no bajan más de 2.

## Fase 7 — Batalla aleatoria
**Planes:** 05 (parte B: cola), 07 (botón Batalla aleatoria, Buscando rival).
- `shared/userActivity.ts`, `shared/queueRules.ts`, tabla `queue_entries`, emparejamiento con candado y latido.

**Criterios de aceptación**
- [ ] Dos personas pulsan "Batalla aleatoria" y en menos de 2 s les sale su rival.
- [ ] Cancelar o cerrar la pestaña saca de la cola (a más tardar en 15 s).
- [ ] Con tres personas, se emparejan las dos primeras y la tercera sigue esperando.
- [ ] La victoria se suma al perfil.

## Fase 8 — Amigos y retos
**Planes:** 02 (amigos), 05 (parte A: invitaciones), 07 (Buscar, Amigos, ventanas de invitación, Retar, Revancha).
- `shared/friendRules.ts`, `shared/inviteRules.ts`, tablas `friend_requests`, `friendships`, `battle_invites`.
- Avisos en vivo de solicitudes y retos.

**Criterios de aceptación**
- [ ] Busco "pe", mando solicitud, le llega en vivo, acepta y nos vemos en la lista con el punto de en línea.
- [ ] Solicitudes cruzadas quedan como amistad sin duplicados; un rechazo bloquea reenviar por 24 h.
- [ ] Reto a un amigo, acepta y empieza la partida; si no responde en 30 s, caduca.
- [ ] No puedo retar a un amigo en partida; si estoy en cola y acepto un reto, salgo de la cola.
- [ ] La batalla entre amigos suma al perfil igual que una aleatoria (D22).

## Fase 9 — Endurecimiento
**Planes:** 08 (seguridad y trampas).
- Límites contra spam (`rate_limits`), partidas marcadas `flagged`, borrar cuenta, palabras prohibidas en nombres.
- Revisión de seguridad completa.

**Criterios de aceptación**
- [ ] `POST /score { count: 500 }` a los 5 s queda recortado y la partida marcada.
- [ ] Un `score` falso por el canal `match:<id>` no cambia el resultado.
- [ ] Los límites de la tabla del Plan 08 §4 se cumplen.
- [ ] En la red del navegador solo hay peticiones al propio sitio y a Supabase.

## Fase 10 (opcional) — Ver al rival
**Planes:** 10 (cámara del rival). Primero el esqueleto del rival; el video con WebRTC solo si hace falta.

**Criterios de aceptación**
- [ ] Veo el esqueleto del rival moverse con menos de medio segundo de retraso.
- [ ] Con el recuadro activo, los fps de inferencia no bajan más de 2.
- [ ] Si falla, la partida sigue igual.

## Después (no implementar todavía)
- Sonido y animaciones.
- Leaderboard global.
- Recuperar la contraseña.
- Soporte para webcam de 60 fps y calibración automática de umbrales.
