# Plan 09 — Despliegue gratuito (Vercel + Supabase) y pruebas

> Estado: **propuesta**. Se arma en la Fase 4 y se usa en todas las demás.

## 1. ¿Es compatible Vercel? (revisado el 2026-11-26)
**Sí, para la página y la API. No, como único servidor de tiempo real.**

| Necesidad del juego | ¿Vercel solo? | Por qué |
|---|---|---|
| Servir la página (build de Vite), el modelo y el WASM de MediaPipe | ✅ | Es un sitio estático; HTTPS incluido (la cámara lo exige) |
| API: registro, amigos, cola, invitaciones, árbitro | ✅ | Vercel Functions (Node) |
| WebSocket propio para presencia, avisos y marcador en vivo | ⚠️ | Vercel ya acepta WebSockets en todos los planes, pero en Hobby **cada conexión se corta a los 5 min** (duración máxima de la función) y **dos conexiones pueden caer en instancias distintas sin memoria compartida**. Su propia documentación pide guardar presencia, salas y pub/sub en un servicio externo (Redis) |
| Cola y partidas en memoria | ❌ | Las funciones no guardan memoria entre peticiones |
| Temporizadores (fin de la partida a los 60 s) | ❌ | No hay proceso corriendo entre peticiones |

**Solución elegida:** Vercel para la página y la API + **Supabase** para la base de datos, las cuentas y el tiempo real. El estado vive en Postgres y los plazos se revisan en cada petición (Plan 04).

Opciones descartadas:
- **Vercel + servidor Node en Render (gratis):** conserva un servidor propio, pero el plan gratuito se duerme tras 15 min sin tráfico (tarda ~1 min en despertar) y hay reportes de cortes de WebSocket.
- **Solo Vercel + Upstash Redis:** todo en Vercel, pero hay que reconectar cada 5 min y coordinar todo con Redis: lo más complejo.

## 2. Plataformas y planes gratuitos
| Servicio | Plan | Límites que importan (verificar en su página antes de empezar) |
|---|---|---|
| **Vercel** | Hobby (gratis) | Solo uso **no comercial** (un proyecto escolar sí entra). Funciones con duración máxima de 300 s. Cuotas mensuales de invocaciones y transferencia de sobra para un proyecto escolar |
| **Supabase** | Free | 2 proyectos activos. 500 MB de base de datos. Realtime: 200 conexiones simultáneas y 100 mensajes por segundo. **Se pausa tras 1 semana sin uso**: reactivarlo desde el panel antes de una presentación |

Uso estimado de una partida: ~120 peticiones a la API por jugador (una por segundo) y ~240 mensajes de Realtime en total. Con el plan gratuito caben unas 25 partidas simultáneas.

## 3. Cómo se arma en Vercel
- **Una sola función:** `api/index.ts` exporta la app Hono de `server/app.ts`. Una función con router arranca en frío una vez y sirve todas las rutas.
- `vercel.json`:
  - *Rewrite* `/api/(.*)` → `/api` (todas las rutas a la función).
  - Cabecera `Content-Security-Policy` con `connect-src 'self' https://<proyecto>.supabase.co wss://<proyecto>.supabase.co` (Plan 08).
  - Cabeceras de caché largas para `/mediapipe/*` (el modelo pesa ~9 MB: que se descargue una sola vez).
- **Build:** Vercel detecta Vite y corre `npm run build`, que ya corre `prebuild` (copia el WASM de MediaPipe) y `typecheck`. Los `.task` ya están en el repositorio.
- **Repositorio que se despliega:** el fork del dueño, **`javierjose201648-cmyk/Six_seven_contador`** (https://github.com/javierjose201648-cmyk/Six_seven_contador). En Vercel se importa **ese** repositorio, no el original.
  - En el repositorio local, `origin` apunta al fork (ahí va `git push`) y `upstream` al original (`Etor23/Six_seven_contador`), solo para traer cambios con `git pull upstream master`.
  - No conectar Vercel a `Etor23/Six_seven_contador`: está en otra cuenta y el dueño no lo administra.
- **Despliegue automático:** conectar el fork a Vercel. Cada *push* a `master` del fork publica en producción; cada rama o PR tiene su URL de vista previa.
- **Región de la función:** la misma región que el proyecto de Supabase (por ejemplo, `iad1` con Supabase en `us-east-1`) para que cada consulta tarde poco.
- La conexión a Postgres usa el **pooler de Supabase en modo transacción** (puerto 6543), porque las funciones abren muchas conexiones cortas. Con `postgres.js`: `prepare: false`.

### Variables de entorno
| Variable | Dónde | Notas |
|---|---|---|
| `VITE_SUPABASE_URL` | Vercel (todas) y `.env.local` | Pública |
| `VITE_SUPABASE_ANON_KEY` | Vercel (todas) y `.env.local` | Pública; RLS la limita |
| `SUPABASE_SERVICE_ROLE_KEY` | Solo Vercel y `.env.local` | **Secreta.** Nunca con `VITE_` |
| `DATABASE_URL` | Solo Vercel y `.env.local` | **Secreta.** URL del pooler |
| `ENABLE_DEV_ROUTES` | Solo en desarrollo y vistas previas | Activa `POST /api/dev/match` (Plan 04). Nunca en producción |

Producción usa un proyecto de Supabase y desarrollo/vistas previas otro (los 2 gratuitos).

## 4. Entorno local (Windows, sin Docker)
- `npm run dev`: Vite, como hoy. Práctica funciona igual, sin internet.
- `npm run dev:api`: la misma app Hono de `server/app.ts` corriendo en Node (`@hono/node-server` + `tsx watch`) en el puerto 3000.
- El proxy de Vite manda `/api` a `localhost:3000`. Así no hace falta la CLI de Vercel para desarrollar (se puede usar `vercel dev` si se prefiere).
- Base de datos y Realtime: el **proyecto de Supabase de desarrollo** (en la nube, gratis).
- Migraciones: `supabase/migrations/*.sql`, aplicadas con la CLI de Supabase (`supabase db push`) o pegándolas en el editor SQL del panel. El esquema de Drizzle (`server/db/schema.ts`) se mantiene igual que el SQL.
- Para probar con dos jugadores en una sola laptop: un navegador normal y otro en incógnito, con cuentas distintas. La cámara la comparten (Chrome lo permite); para partidas reales, dos laptops con la URL de vista previa de Vercel.

## 5. Estrategia de pruebas
| Nivel | Qué | Herramienta | Corre en |
|---|---|---|---|
| Lógica pura | `src/core/**`, `shared/**` (partida, cola, invitaciones, amistades, reloj, validación de conteo, nombres) | Vitest, sin red ni base de datos, tiempo como parámetro | `npm test`, siempre |
| API | Rutas de `server/app.ts` llamadas con `app.request()` de Hono | Vitest + **PGlite** (Postgres dentro del proceso, sin Docker) con las migraciones aplicadas (más un esquema `auth.users` mínimo de prueba, porque en Supabase lo crea Auth). Auth y Realtime se sustituyen por dobles de prueba | `npm test` |
| Carreras | Dos `ready` a la vez, tres entradas a la cola a la vez, aceptar una invitación dos veces | Vitest + PGlite, peticiones en paralelo | `npm test` |
| Fixtures reales | Reproducir `tests/fixtures/*.json` dentro de una ventana de partida simulada | Vitest | `npm test` |
| De punta a punta | Partida completa en dos laptops sobre la URL de Vercel | Manual, con lista de chequeo | Al cerrar cada fase |

- `npm run typecheck` y `npm test` cubren cliente, `shared` y `server`.
- Como en Supabase las reglas RLS y de canales no corren en PGlite, se prueban **a mano** con dos cuentas en el proyecto de desarrollo (criterios del Plan 03 y 08), y se anotan los resultados en la fase.

### Lista de chequeo manual por fase
- [ ] Registro, login y logout en la URL de Vercel.
- [ ] Dos laptops: batalla aleatoria completa; el 3-2-1 sale al mismo tiempo.
- [ ] Cerrar la pestaña a media partida: el otro ve el aviso, sigue hasta los 60 s y gana si supera el conteo congelado.
- [ ] Recargar a media partida: se vuelve a la partida.
- [ ] Desde la consola, intentar escribir en tablas o canales ajenos: no se puede.
- [ ] fps de cámara e inferencia en partida iguales a Práctica en la laptop objetivo.

## Cómo quedó (Fase 4)
- **Proyectos de Supabase:** `contador67-dev` (`us-west-2`) y `contador67-prod` (`us-east-2`). La función de Vercel va en **`cle1`** (junto a producción), fijada en `vercel.json` (`regions`).
- **CSP:** no va como cabecera en `vercel.json`. `vite.config.ts` rellena la etiqueta `meta` de `index.html` con el proyecto de `VITE_SUPABASE_URL`, así cada entorno permite solo el suyo y sin variables queda `'self'`.
- **Claves:** Supabase retira las claves `anon` y `service_role` a inicios de 2027. `VITE_SUPABASE_ANON_KEY` lleva la clave **publishable** y `SUPABASE_SERVICE_ROLE_KEY` una clave **secret**; los nombres de las variables no cambiaron.
- **Importaciones:** `server/`, `shared/` y `api/` usan extensión `.js` en las rutas relativas (el paquete es ESM y la función corre en Node).

## Pasos
1. Crear los proyectos de Supabase (dev y prod) y apagar la confirmación por correo en Auth.
2. Crear el proyecto de Vercel conectado al repositorio; poner las variables de entorno.
3. `api/index.ts`, `server/app.ts` con `/api/health`, `vercel.json`. Primer despliegue: Práctica funcionando en la URL de Vercel.
4. `dev:api` + proxy de Vite.
5. PGlite en las pruebas con la primera migración.
6. Desde aquí, cada fase termina desplegada y con la lista de chequeo.

## Criterios de aceptación
- [ ] La URL de Vercel abre Práctica y cuenta igual que en local, con HTTPS y cámara.
- [ ] `GET /api/health` responde en producción.
- [ ] Un *push* a `master` publica solo; una rama tiene su URL de vista previa.
- [ ] Ninguna clave secreta está en el repositorio ni en `dist/`.
- [ ] `npm test` pasa sin internet (la lógica y la API con PGlite).

Fuentes revisadas: documentación de Vercel sobre WebSockets y límites de funciones; documentación de Render sobre su plan gratuito; precios y límites de Realtime de Supabase.
