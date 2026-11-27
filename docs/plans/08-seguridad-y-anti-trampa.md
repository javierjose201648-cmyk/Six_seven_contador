# Plan 08 — Seguridad, privacidad y trampas

> Estado: **propuesta**. Lo básico (claves, RLS, validación) entra desde la Fase 4; el resto en la Fase 9.

## Lo que hay que decir claro
El conteo se hace en la laptop de cada jugador y el servidor **no ve la cámara**. Alguien con conocimientos puede abrir las herramientas del navegador y mandar un conteo inventado. **No se puede evitar al 100%** sin mandar el video o los puntos del cuerpo al servidor. Este plan pone límites razonables para que hacer trampa sea difícil y obvio, y deja la opción fuerte para después.

## 1. Claves y acceso a los datos
| Clave | Dónde vive | Qué puede hacer |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` (pública) | En el cliente (`VITE_…`) | Iniciar sesión y entrar a los canales permitidos. **Nada más**, por RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | **Solo** en las variables de entorno de Vercel (servidor) | Todo. Nunca con prefijo `VITE_`, nunca en el repositorio |
| `DATABASE_URL` | **Solo** en Vercel | Conexión directa de la API a Postgres |

- **RLS activado en todas las tablas** y sin políticas de escritura para el cliente: aunque alguien use la clave pública desde la consola, no puede modificar perfiles, partidas ni amistades. Todo cambio pasa por `/api/*`.
- **Canales de Realtime privados** con reglas (Plan 03): `user:<id>` solo lo escucha su dueño y solo escribe la API; `match:<id>` solo los dos jugadores.
- `.env.local` en `.gitignore`. Un `.env.example` con los nombres, sin valores.

## 2. Cuentas y sesiones
- Supabase Auth guarda las contraseñas con hash; nunca pasan por nuestros logs.
- Cada petición a la API lleva `Authorization: Bearer <token>`; `server/auth/verify.ts` lo valida y obtiene el `userId`. **El `userId` nunca se toma del cuerpo de la petición.**
- Al ir el token en una cabecera (no en una cookie), otra página no puede hacer peticiones a nombre del usuario (sin CSRF).
- Mismo mensaje para "usuario no existe" y "contraseña incorrecta".
- Supabase Auth ya limita intentos de login; se revisan sus límites en el panel.

## 3. Validación de todo lo que entra
- Cada petición se valida con Zod (`shared/protocol.ts`). Lo que no cumple → `400`.
- Cada aviso de Realtime que recibe el cliente también se valida (otro jugador podría mandar basura por `match:<id>`).
- La API revisa que los ids le pertenecen al usuario (la partida es suya, la invitación es para él, etc.).
- Consultas siempre con parámetros (Drizzle), nunca armando SQL con texto.

## 4. Límites contra spam (`server/config.ts`)
| Acción | Límite |
|---|---|
| Registro | 3 cuentas por hora por IP |
| Búsqueda de usuarios | 30 por minuto |
| Solicitudes de amistad | 20 por hora; 50 pendientes máximo |
| Invitaciones de batalla | 5 por minuto |
| `POST /score` | 3 por segundo |

Como las funciones de Vercel no comparten memoria, los contadores de límites se guardan en una tabla `rate_limits (key, window_start, count)` de Postgres. Es suficiente para un proyecto escolar.

## 5. Trampas en el conteo (`shared/scoreValidator.ts`, puro)
| Trampa | Defensa |
|---|---|
| Mandar un conteo enorme | Ritmo máximo: el conteo no puede subir más de `MAX_COUNT_RATE` por segundo desde el último aceptado, más un margen. Lo que sobra se recorta y la partida se marca `flagged` |
| Mandar conteos antes del 3-2-1 o después del final | Solo se aceptan en `PLAYING` y `COLLECTING` |
| Cambiar el conteo del rival | Cada jugador solo manda el suyo; la API sabe quién es por el token |
| Bajar el conteo para "reiniciar" | El conteo nunca baja |
| Reenviar peticiones viejas | `seq` debe ser creciente |
| Alargar la partida | `starts_at` y `ends_at` los decide la API |
| Falsificar el conteo en vivo del canal | Solo se muestra; el resultado usa el oficial guardado por la API |
| Desconectarse a propósito cuando va perdiendo | No sirve: su conteo se congela y el rival sigue jugando hasta los 60 s (D23) |
| Desconectarse a propósito cuando va **ganando** | No sirve: quien abandona nunca gana (D23). Lo mejor que saca es un empate, y el rival tiene el resto del tiempo para superarlo |
| Farmear victorias con otra cuenta en aleatoria | No repetir rival seguido (Plan 05); registro limitado por IP |

**`MAX_COUNT_RATE` se calibra con datos reales**, como los demás umbrales: el ritmo más alto de `tests/fixtures/` (por ejemplo la serie "muy rápida") más ~50%. También hay un techo total para 60 s.

### Opción fuerte, para después (no en el MVP)
Mandar a la API los **puntos del cuerpo** (los 11 que ya se graban con la tecla `R`) y que recuente con el mismo `src/core/`, que es puro y corre en Node. Así no se confía en el número, sino en los puntos. Sigue siendo falsificable, pero cuesta mucho más. Costo: más datos y más uso de las funciones (cuidar los límites gratuitos de Vercel). Se reabre si aparecen trampas.

## 6. Privacidad
- **El video nunca sale de la laptop.** Solo viaja el conteo.
- Solo se guarda: nombre de usuario, contraseña (hash, en Supabase Auth), amistades y partidas. Sin correo real, sin nombre real, sin fotos.
- La búsqueda devuelve nombre y victorias, nada más.
- La presencia de `lobby` la ve cualquier usuario con sesión, pero solo trae `userId` y estado. Si se quiere que solo la vean los amigos, se cambia a un canal por usuario (más canales por conexión).
- CSP: `connect-src 'self' https://<proyecto>.supabase.co wss://<proyecto>.supabase.co`. La telemetría de MediaPipe (D15) sigue bloqueada. Se pone como cabecera en `vercel.json`.
- Borrar cuenta (`DELETE /api/me`): borra el usuario de Auth (y en cascada perfil, solicitudes, amistades); en las partidas del rival queda "Jugador eliminado". Fase 9.

## 7. Moderación de nombres
- Palabras prohibidas y nombres reservados (`admin`, `soporte`…) en `shared/username.ts`.
- Reportar usuarios queda fuera del MVP.

## Pasos
1. Fase 4: claves en Vercel, RLS en todas las tablas, `verify.ts`, Zod, CSP.
2. Fase 5: reglas de los canales de Realtime.
3. Fase 6: `scoreValidator` + pruebas + calibrar `MAX_COUNT_RATE` con los fixtures.
4. Fase 9: límites, `flagged`, borrar cuenta, revisión de seguridad completa.

## Cómo quedó (Fase 9)
- **Registro directo:** además de la API, Supabase Auth permite crear cuentas con la clave pública. Se apaga "Allow new users to sign up" en cada proyecto; `npm run check:security` lo comprueba.
- **Límites:** `server/rateLimit.ts`, una fila por clave en `rate_limits`, ventana fija desde la primera petición. El de registro cuenta cuentas creadas y guarda la IP con hash.
- **Borrar cuenta:** no se permite en plena partida (`409 match_busy`). `matches.player1_id` y `player2_id` quedan en `null` (`0007_hardening.sql`).

## Criterios de aceptación
- [ ] Buscar `SERVICE_ROLE` en el build del cliente (`dist/`) no encuentra nada.
- [ ] Con la clave pública, desde la consola, no puedo escribir en ninguna tabla.
- [ ] Mandar a mano `POST /score { count: 500 }` a los 5 s deja el conteo en el máximo plausible y marca la partida.
- [ ] Un conteo mandado después del final no cambia el resultado.
- [ ] Mandar un `score` falso por el canal `match:<id>` no cambia el resultado.
- [ ] En las herramientas de red del navegador solo hay peticiones al propio sitio y a Supabase.

## Pruebas
- Unitarias de `scoreValidator` con secuencias legítimas (fixtures) y tramposas.
- De la API: peticiones sin token, con token de otro usuario, ids ajenos, cuerpos inválidos, límites.
