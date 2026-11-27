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

Cada fase se trabaja en un chat aparte. Para abrirlo basta con:
> Implementa la Fase N del ROADMAP.

## Cómo trabajar una fase en línea
Quien implemente una fase sigue estos pasos sin esperar más instrucciones.

**1. Leer, en este orden**
1. `CLAUDE.md`.
2. `docs/plans/00-vision-general.md`.
3. Los planes que la fase indica en **Planes**, completos. Del Plan 07, solo lo que la tabla "Pasos (por fase)" asigna a esta fase.
4. `docs/plans/08-seguridad-y-anti-trampa.md` §1–3 (claves, acceso a datos, validación): aplican a todas las fases.
5. `docs/plans/09-despliegue-y-pruebas.md`: cómo se despliega (desde el fork del dueño) y cómo se prueba.
6. `docs/DECISIONS.md`, sobre todo D20 en adelante.
7. Las **Notas para esta fase**, si la fase las tiene.

**2. Revisar lo que ya existe** (`server/`, `shared/`, `api/`, `supabase/migrations/`, `src/net/`, `src/ui/`, `src/app/`) y construir encima con sus mismas convenciones. No rehacer lo de fases anteriores.

**3. Reglas**
- **Solo esta fase.** Lo que pertenece a una fase posterior no se implementa; si hace falta un reemplazo temporal para probar, se deja anotado en el ROADMAP dentro de la fase que lo completará.
- **Práctica no cambia:** todas sus pruebas siguen en verde y se comporta igual.
- **El dueño hace lo de los paneles** de Supabase, Vercel y GitHub (crear proyectos, aplicar migraciones en desarrollo y producción, cambiar ajustes, poner claves). Se le dice qué hacer **paso a paso**, en español y en orden. Las claves nunca van en el código, el repositorio ni el chat.
- **Dependencias nuevas:** antes de instalarlas, decir cuáles y para qué.
- **Si el plan choca con la realidad** (límites gratuitos, versiones, algo que no funciona en Windows), preguntar antes de cambiar el diseño. Si el dueño aprueba un cambio, se actualiza el plan y, si es una decisión, `DECISIONS.md`.
- **Pruebas automáticas primero.** Lo que se pueda comprobar con código (Vitest, PGlite o un script contra el proyecto de Supabase de **desarrollo** con usuarios de prueba creados por el propio script) se automatiza. Solo queda como prueba manual lo que de verdad lo necesita: cámara, dos laptops, cortar el wifi, ver la pantalla.
- **Las pruebas manuales que quedan** se entregan al dueño como una lista numerada con pasos exactos y resultado esperado. Para dos jugadores en una laptop: una ventana normal y otra de incógnito, con cuentas distintas.

**4. Terminar**
- `npm run typecheck` y `npm test` en verde.
- Desplegado en Vercel (push a `master` del fork, ver Plan 09) y probado en la URL de producción.
- La lista de chequeo manual del Plan 09 §5 que aplique a la fase.
- Cada criterio de aceptación de la fase revisado uno por uno y marcado en este archivo, con una línea de resultado cuando haga falta explicar cómo se comprobó.
- Commit y push solo cuando el dueño lo pida.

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

**Notas para esta fase**
- No hay partidas, cola ni amigos todavía. El canal `match:<id>` se crea con sus reglas, pero sin uso; sus reglas se prueban con una fila de prueba o se dejan para la Fase 6, anotándolo aquí.
- Presencia sin amigos: por ahora el punto de en línea se calcula para todos los usuarios con sesión. La Fase 8 lo limita a los amigos; anotarlo en esa fase.
- Las reglas de los canales privados (RLS sobre `realtime.messages`) no corren en PGlite. Se comprueban con un script (por ejemplo, `scripts/check-realtime.mjs`) contra el proyecto de **desarrollo**: crea dos usuarios de prueba, intenta escuchar y publicar en canales ajenos y debe fallar; escuchar el propio debe funcionar. El script borra sus usuarios al terminar.
- Supabase tiene un ajuste de Realtime para permitir solo canales privados. Si hace falta cambiarlo, decirle al dueño dónde, en los dos proyectos.
- El desfase del reloj se prueba con `shared/clockSync.ts` (relojes desfasados simulados). La prueba manual con el reloj de Windows adelantado queda para el dueño.

**Cómo quedó (2026-11-27, desplegado)**
- `0003_realtime.sql` aplicada y "Allow public access" apagado en desarrollo y producción (hecho por el dueño; en producción se comprobó que los canales conectan, no sus restricciones).
- En producción, con dos cuentas de prueba (`prueba_a_67`, `prueba_b_67`): presencia y "una sola pestaña" funcionan.
- Con Tailscale activo, el navegador no avisó del corte de wifi (sin eventos `offline`/`online`): la app se enteró por la caída del WebSocket, así que el aviso de sin conexión puede tardar en salir.
- `npm run check:realtime` comprueba contra el proyecto de desarrollo los canales y el código de conexión de la app (`src/net/realtime.ts`), y borra sus usuarios de prueba.
- Las reglas de `match:<id>` usan `public.is_match_player`, que por ahora responde que nadie juega. La lógica de las reglas se prueba además en PGlite con un sustituto mínimo de `auth` y `realtime` (`tests/server/testApp.ts`).
- El punto de en línea se ve en Inicio (el propio) y en el perfil de cualquier usuario (`#/perfil/<nombre>`).
- El desfase del reloj se escribe en la consola del navegador (líneas que empiezan con `Reloj:`).
- `server/realtime/notify.ts` está probado pero ninguna ruta lo usa todavía.
- La presencia la escribe cada navegador: un usuario con conocimientos podría anunciarse con el id de otro (se vería en línea sin estarlo, o desconectaría su pestaña).

**Criterios de aceptación**
- [x] No puedo escuchar canales ajenos ni publicar en `user:<id>` desde la consola.
  - Resultado: `check:realtime` en desarrollo, con la clave pública y la sesión de un usuario (lo mismo que se puede hacer desde la consola), por WebSocket y por HTTP.
- [ ] Con el reloj de Windows adelantado 1 minuto, el desfase calculado sale correcto (±50 ms).
  - Probado con relojes simulados (`tests/shared/clockSync.test.ts`); en producción, sin tocar la hora, el desfase medido fue de 10–15 ms. Falta la prueba con el reloj adelantado.
- [x] Apago el wifi 5 s: al volver, la app se pone al día sola.
  - Resultado: en producción, con ~11 s sin wifi, la pestaña visible se reconectó ~5 s después de volver la red y pidió `/api/me`. La otra cuenta, en otra ventana, tardó ~75 s en volver a verse en línea (se recuperó sin recargar); causa sin investigar.
- [ ] Otro usuario me ve en línea al entrar y fuera de línea pocos segundos después de cerrar la pestaña.
  - En producción se vio "En línea" y, después de cerrar la ventana, "Fuera de línea", pero no se midió cuánto tardó. En desarrollo, al cortar la conexión tarda ~3 s.

## Fase 6 — Batallas
**Planes:** 04 (batallas), 06 (cliente de juego), 07 (Revisión de cámara, Batalla, Resultados), 08 (`scoreValidator`).
- `shared/gameRules.ts`, `shared/matchMachine.ts`, `shared/matchResult.ts`, `shared/scoreValidator.ts`.
- Tabla `matches`, rutas de la partida con bloqueo de fila y plazos.
- `stepSession` con `autoReset: false`, `src/core/match.ts`, `scoreReporter.ts`, `gameLoop.ts`, `cameraService.ts`, `battleController.ts`, `battleHud.ts`.
- Abandono según D23: la partida sigue para el que se queda y quien abandona nunca gana.
- Partida forzada solo en desarrollo (`POST /api/dev/match`) para probar sin cola ni amigos.
- Pendiente de la Fase 5: reemplazar `public.is_match_player` (migración nueva) para que consulte `matches`; ampliar `scripts/check-realtime.ts` (los dos jugadores entran a `match:<id>`, un tercero no); unirse a `match:<id>` en el cliente y usar `notify.ts` desde las rutas.

**Cómo quedó (código terminado; falta aplicar la migración en producción, desplegar y probar en dos laptops)**
- **Antes de desplegar hay que aplicar `0004_matches.sql`** (desarrollo y producción): sin la tabla `matches`, `GET /api/me` falla y nadie puede entrar.
- `0004_matches.sql` aplicada en desarrollo; `npm run check:realtime` pasa completo: los dos jugadores entran a `match:<id>` y se ven, el conteo en vivo llega al rival y un tercero no entra. Falta aplicarla en producción.
- La partida de prueba (`POST /api/dev/match`) se quitó en la Fase 7: ahora las partidas se crean con "Batalla aleatoria".
- `MAX_COUNT_RATE` = 4.5 por segundo (la serie más rápida de `tests/fixtures/` mantiene 3 por segundo) más un margen de 5 (`shared/gameRules.ts`).
- Un usuario solo puede estar en una partida sin terminar: dos índices parciales y, al crearla, bloqueo de los dos perfiles.
- El conteo final se acepta como tal desde 1 s antes del final, por el error del reloj del cliente.
- Quien se queda callado en los últimos 10 s **no** cuenta como abandono (los 10 s no se completan dentro de la partida): se usa su último conteo y puede ganar. El botón Salir sí cuenta siempre.
- La cámara y el detector quedan abiertos entre la revisión, la batalla y los menús (la luz de la cámara sigue encendida) hasta cerrar sesión o salir de Práctica.
- La presencia de `lobby` sigue anunciando siempre `idle` (la usa la Fase 8).
- El historial de partidas del perfil (`GET /api/matches`, Planes 01 y 07) no está asignado a ninguna fase y no se hizo.
- Comprobado en el navegador contra una base de datos en memoria, un Supabase simulado (sin Realtime), una cámara simulada y un rival automático: revisión de cámara, batalla, aviso de abandono, confirmación de salida, volver tras recargar, resultados y Práctica. Sin Realtime la partida avanza igual con las respuestas de la API.

**Criterios de aceptación**
- [ ] En dos laptops, el 3-2-1 y el "¡YA!" salen al mismo tiempo a simple vista.
- [ ] El conteo del rival se ve con menos de 1 s de retraso; a los 60 s los dos ven el mismo resultado.
- [x] Six sevens hechos durante el 3-2-1 o después del final no cuentan.
  - Resultado: grabaciones reales reproducidas dentro de una ventana de partida simulada (`tests/core/match.test.ts`) y el servidor rechaza conteos fuera de la partida (`tests/shared/matchMachine.test.ts`).
- [x] 15 contra 15 es empate y los dos suman un empate.
  - Resultado: partida completa contra la API con PGlite (`tests/server/matches.test.ts`).
- [ ] Recargar a media partida vuelve a la partida con mi conteo.
  - En el navegador simulado se volvió a la partida; que se conserve el conteo está probado solo en `tests/core/match.test.ts`.
- [ ] El rival abandona con 12: me sale el aviso, sigo hasta los 60 s; con 13 o más gano, con 12 o menos empate.
  - El resultado está probado (`matchMachine`, `matchResult`, API) y el aviso se vio con un rival automático. Falta con dos personas.
- [ ] Práctica funciona igual que antes y los fps de inferencia en partida no bajan más de 2.
  - Las pruebas de Práctica siguen en verde; los fps se miden en la laptop objetivo.

## Fase 7 — Batalla aleatoria
**Planes:** 05 (parte B: cola), 07 (botón Batalla aleatoria, Buscando rival).
- `shared/userActivity.ts`, `shared/queueRules.ts`, tabla `queue_entries`, emparejamiento con candado y latido.
- Pendiente de la Fase 6: quitar la partida de prueba (`src/ui/components/devMatch.ts`, `server/routes/dev.ts`, `devTools` en `/api/me`, `ENABLE_DEV_ROUTES`); "Batalla aleatoria" pasa por `#/camara` y "Continuar" debe seguir hacia la cola; agregar "Otra batalla aleatoria" en Resultados.

**Cómo quedó (código terminado; falta aplicar las migraciones, desplegar y probar en dos laptops)**
- **Antes de probar o desplegar hay que aplicar `0006_queue.sql`** (desarrollo y producción), después de `0004_matches.sql`. Se pega en el editor SQL del panel.
- "Batalla aleatoria" pasa por la revisión de cámara solo si no se hizo en esta visita (Plan 07 §7).
- El latido también empareja, no solo la entrada: así no se quedan dos esperando cuando alguien vuelve a la cola tras una partida cancelada.
- Sin el aviso en vivo (`match.found`), el que espera se entera con el siguiente latido, hasta 5 s después.
- Pasados 2 minutos solo se avisa que hay pocos jugadores; la sugerencia de invitar a un amigo queda para la Fase 8.
- Con la pestaña mucho tiempo en segundo plano, el navegador puede espaciar los latidos y sacarla de la cola; al volver a latir entra de nuevo, al final.
- Comprobado en el navegador con base de datos en memoria, cuentas simuladas, cámara falsa (el botón "Continuar" se activó a mano), sin Realtime y un rival por peticiones: Inicio → cámara → cola, emparejamiento, vuelta a la cola cuando el rival no confirma, Cancelar, "Otra batalla aleatoria" y salida de la cola al recargar.

**Criterios de aceptación**
- [ ] Dos personas pulsan "Batalla aleatoria" y en menos de 2 s les sale su rival.
  - La API empareja en la misma petición (`tests/server/queue.test.ts`). Falta medirlo con dos laptops.
- [x] Cancelar o cerrar la pestaña saca de la cola (a más tardar en 15 s).
  - Resultado: pruebas de la API (cancelar; 15 s sin latido) y, en el navegador simulado, Cancelar y recargar sacaron de la cola. Falta verlo en producción.
- [x] Con tres personas, se emparejan las dos primeras y la tercera sigue esperando.
  - Resultado: pruebas de la API con PGlite, también con las tres entrando a la vez.
- [x] La victoria se suma al perfil.
  - Resultado: partida aleatoria completa desde la cola contra la API con PGlite.

## Fase 8 — Amigos y retos
**Planes:** 02 (amigos), 05 (parte A: invitaciones), 07 (Buscar, Amigos, ventanas de invitación, Retar, Revancha).
- `shared/friendRules.ts`, `shared/inviteRules.ts`, tablas `friend_requests`, `friendships`, `battle_invites`.
- Avisos en vivo de solicitudes y retos.
- Pendiente de la Fase 6: botón "Revancha" en Resultados; anunciar `queue` y `match` en la presencia de `lobby`.
- Pendiente de la Fase 5: limitar el punto de en línea a los amigos (`onlineUserIds` en `shared/presence.ts`) y agregar los avisos `friend.*` y `battle.*` a `userNoticeSchema`.
- Las migraciones `0002_friends.sql` y `0005_invites.sql` se aplicarán después de otras con número mayor: pegarlas en el editor SQL (con `supabase db push` haría falta `--include-all`).
- Pendiente de la Fase 7: en Buscando rival, tras 2 minutos, ofrecer "¿Invitar a un amigo?"; pasar `hasSentInvite` real a `shared/userActivity.ts` desde la cola; crear la partida de un reto con `matches.insert` y `matches.announce` (`insert` ya saca a los dos de la cola); cancelar las invitaciones pendientes al crear una partida; volver a agregar el error `match_busy`.

**Cómo quedó (2026-11-27; falta probar en dos laptops)**
- El dueño aplicó las migraciones. En desarrollo se comprobó que existen las tablas con RLS y `npm run check:realtime` pasa completo. Sin `battle_invites` (`0005`), la cola y la creación de partidas fallan.
- "Retar" se activa con el amigo en línea y fuera de partida, **aunque esté buscando rival** (el Plan 05 define "libre" como sin partida activa; así se puede aceptar un reto desde la cola).
- Mandar un reto saca de la cola; con un reto enviado sin respuesta no se puede entrar a la cola (`invite_pending`).
- El rechazo de una solicitud y su cancelación no se avisan en vivo: las listas se vuelven a pedir al abrir Inicio, Amigos o al buscar.
- La respuesta a un reto se pregunta además cada 3 s por si el aviso se pierde.
- Los límites por minuto y por hora (invitaciones, solicitudes, búsqueda) quedan para la Fase 9; sí están los topes de 200 amigos y 50 solicitudes pendientes, y la espera de 24 h.
- Las reglas de los canales no cambiaron: no hay migración de Realtime nueva.
- Se reservó el nombre de usuario `search` (chocaría con `GET /api/users/search`).
- Comprobado en el navegador con base de datos en memoria, cuentas y Realtime simulados, un rival por peticiones y sin cámara (el botón "Continuar" se activó a mano): solicitud en vivo, aceptar, punto de en línea y "En partida", buscar, retar, caducar a los 30 s, rechazar, aceptar y entrar a la batalla, Revancha y eliminar amigo.

**Criterios de aceptación**
- [ ] Busco "pe", mando solicitud, le llega en vivo, acepta y nos vemos en la lista con el punto de en línea.
  - Probado con la API (`tests/server/friends.test.ts`) y en el navegador simulado. Falta con Supabase real y dos cuentas.
- [x] Solicitudes cruzadas quedan como amistad sin duplicados; un rechazo bloquea reenviar por 24 h.
  - Resultado: pruebas de la API con PGlite, también con las dos solicitudes a la vez.
- [ ] Reto a un amigo, acepta y empieza la partida; si no responde en 30 s, caduca.
  - Probado con la API (`tests/server/invites.test.ts`), el cliente (`tests/app/social.test.ts`) y en el navegador simulado. Falta con dos laptops.
- [x] No puedo retar a un amigo en partida; si estoy en cola y acepto un reto, salgo de la cola.
  - Resultado: pruebas de la API; en el navegador simulado, "Retar" se desactiva con el amigo en partida.
- [x] La batalla entre amigos suma al perfil igual que una aleatoria (D22).
  - Resultado: partida completa desde un reto contra la API con PGlite.

## Fase 9 — Endurecimiento
**Planes:** 08 (seguridad y trampas).
- Límites contra spam (`rate_limits`), partidas marcadas `flagged`, borrar cuenta, palabras prohibidas en nombres.
- Pendiente de la Fase 8: los límites por tiempo de invitaciones (5 por minuto), solicitudes (20 por hora) y búsqueda (30 por minuto).
- Revisión de seguridad completa.
- Pendiente de la Fase 6: al borrar una cuenta, las partidas del rival deben quedar como "Jugador eliminado" (hoy `matches` borra en cascada).

**Cómo quedó (código terminado; falta aplicar la migración, cambiar un ajuste de Supabase y desplegar)**
- **Antes de desplegar hay que aplicar `0007_hardening.sql`** (desarrollo y producción): sin la tabla `rate_limits`, la búsqueda, las solicitudes, los retos, el conteo de las batallas y el registro fallan.
- **Hay que apagar "Allow new users to sign up"** en Authentication (desarrollo y producción). La revisión encontró que hoy, con la clave pública, se puede crear una cuenta directamente en Supabase, saltándose las reglas de nombres y el límite de registro. La API crea las cuentas con la clave secreta, que no depende de ese ajuste.
- Límites en `server/config.ts` (`RATE_LIMITS`), con ventana fija desde la primera petición: al empezar una ventana nueva pueden juntarse hasta el doble en poco tiempo. Las peticiones rechazadas dan `429 rate_limited`.
- El registro cuenta **cuentas creadas** (no intentos fallidos), 3 por hora por IP; la IP se guarda con hash. Ojo en una presentación: varias personas en la misma red comparten el límite.
- Las partidas ya se marcaban `flagged` desde la Fase 6; no hay pantalla que las muestre (se consultan en el panel).
- Borrar cuenta: botón en "Mi perfil". Se rechaza en plena partida. Las partidas del rival se conservan como "Jugador eliminado".
- Palabras prohibidas en `shared/username.ts`; solo se revisan al registrarse, así que ninguna cuenta anterior se queda sin poder entrar.
- Además: cuerpos de más de 4 KB se rechazan y `vercel.json` agrega cabeceras contra incrustar la página y adivinar tipos.
- `npm run check:security` (nuevo) en desarrollo, antes de la migración y del ajuste: pasa RLS, sin políticas, nada legible ni modificable con la clave pública; falla lo que depende de esos dos pasos.
- `npm audit` sin vulnerabilidades y ninguna clave secreta en `dist/`.
- Comprobado en el navegador con base de datos en memoria, Supabase Auth simulado y sin Realtime: aviso de nombre no permitido, registro y borrado de cuenta.

**Criterios de aceptación**
- [x] `POST /score { count: 500 }` a los 5 s queda recortado y la partida marcada.
  - Resultado: prueba de la API con PGlite (`tests/server/hardening.test.ts`): queda en 27.
- [x] Un `score` falso por el canal `match:<id>` no cambia el resultado.
  - Resultado: por revisión del código (no se probó enviando uno falso). La API no escucha ese canal; el cliente solo usa ese número para dibujar el marcador en vivo, y Resultados pide el resultado a la API.
- [x] Los límites de la tabla del Plan 08 §4 se cumplen.
  - Resultado: pruebas de la API con PGlite, también con peticiones a la vez. El tope de 50 solicitudes pendientes ya existía desde la Fase 8.
- [ ] En la red del navegador solo hay peticiones al propio sitio y a Supabase.
  - En las pantallas probadas en local solo hubo peticiones al propio sitio y al Supabase simulado, y la CSP bloquea el resto. Falta mirarlo en producción, también durante Práctica y una batalla.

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
