import { Hono } from 'hono';
import type { AuthProvider } from '../auth/provider.js';
import { requireAuth } from '../auth/verify.js';
import type { AuthVariables } from '../auth/verify.js';
import { ruleError } from '../errors.js';
import type { QueueService } from '../services/queueService.js';

export function queueRoutes(deps: { auth: AuthProvider; queue: QueueService }) {
  const app = new Hono<{ Variables: AuthVariables }>();
  const auth = requireAuth(deps.auth);

  // No bodies: who is asking comes from the token (Plan 08).
  for (const action of ['join', 'heartbeat'] as const) {
    app.post(`/${action}`, auth, async (c) => {
      const result = await deps.queue[action](c.get('userId'));
      return 'error' in result ? ruleError(c, result.error) : c.json(result);
    });
  }
  app.post('/leave', auth, async (c) => c.json(await deps.queue.leave(c.get('userId'))));

  return app;
}
