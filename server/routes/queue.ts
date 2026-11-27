import { Hono } from 'hono';
import type { AuthProvider } from '../auth/provider.js';
import { requireAuth } from '../auth/verify.js';
import type { AuthVariables } from '../auth/verify.js';
import type { QueueService } from '../services/queueService.js';

export function queueRoutes(deps: { auth: AuthProvider; queue: QueueService }) {
  const app = new Hono<{ Variables: AuthVariables }>();
  const auth = requireAuth(deps.auth);

  // No bodies: who is asking comes from the token (Plan 08).
  app.post('/join', auth, async (c) => c.json(await deps.queue.join(c.get('userId'))));
  app.post('/heartbeat', auth, async (c) => c.json(await deps.queue.heartbeat(c.get('userId'))));
  app.post('/leave', auth, async (c) => c.json(await deps.queue.leave(c.get('userId'))));

  return app;
}
