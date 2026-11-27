import { Hono } from 'hono';
import type { AuthProvider } from './auth/provider.js';
import { API_PREFIX } from './config.js';
import type { Db } from './db/types.js';
import { apiError } from './errors.js';
import { authRoutes } from './routes/auth.js';
import { timeRoutes } from './routes/time.js';
import { userRoutes } from './routes/users.js';

export interface AppDeps {
  db: Db;
  auth: AuthProvider;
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
    built.route('/auth', authRoutes(deps));
    built.route('/', userRoutes(deps));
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
