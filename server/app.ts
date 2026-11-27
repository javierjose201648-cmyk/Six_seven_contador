import { Hono } from 'hono';
import type { AuthProvider } from './auth/provider.js';
import { API_PREFIX } from './config.js';
import type { Db } from './db/types.js';
import { apiError } from './errors.js';
import type { Notifier } from './realtime/notify.js';
import { authRoutes } from './routes/auth.js';
import { devRoutes } from './routes/dev.js';
import { matchRoutes } from './routes/matches.js';
import { timeRoutes } from './routes/time.js';
import { userRoutes } from './routes/users.js';
import { createMatchService } from './services/matchService.js';

export interface AppDeps {
  db: Db;
  auth: AuthProvider;
  notifier: Notifier;
  /** Server clock, in ms; tests move it by hand. */
  now?: () => number;
  devRoutes?: boolean;
}

/**
 * Builds the API. Dependencies come from a factory called on the first request that needs them, so
 * /api/health answers even when an environment variable is missing. Tests pass PGlite and fakes.
 */
export function createApp(getDeps: () => AppDeps): Hono {
  const app = new Hono().basePath(API_PREFIX);
  let routes: Hono | null = null;
  const buildRoutes = (): Hono => {
    const deps = getDeps();
    const built = new Hono().basePath(API_PREFIX);
    const matches = createMatchService({ ...deps, now: deps.now ?? Date.now });
    const devTools = deps.devRoutes ?? false;
    built.route('/auth', authRoutes(deps));
    built.route('/matches', matchRoutes({ auth: deps.auth, matches }));
    if (devTools) built.route('/dev', devRoutes({ ...deps, matches }));
    built.route('/', userRoutes({ ...deps, matches, devTools }));
    built.notFound((c) => apiError(c, 404, 'not_found', 'Not found'));
    built.onError(handleError);
    return built;
  };

  app.get('/health', (c) => c.json({ ok: true }));
  // Also before the dependencies: building them would add to the round trip being measured.
  app.route('/time', timeRoutes());
  app.all('*', (c) => (routes ??= buildRoutes()).fetch(c.req.raw));
  app.onError(handleError);
  return app;
}

const handleError: Parameters<Hono['onError']>[0] = (error, c) => {
  console.error(error);
  return apiError(c, 500, 'internal_error', 'Internal error');
};
