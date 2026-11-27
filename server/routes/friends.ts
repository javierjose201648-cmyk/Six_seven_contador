import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import { friendRequestSchema } from '../../shared/protocol.js';
import type { AuthProvider } from '../auth/provider.js';
import { requireAuth } from '../auth/verify.js';
import type { AuthVariables } from '../auth/verify.js';
import type { Limiter } from '../rateLimit.js';
import { ruleError } from '../errors.js';
import type { FriendOutcome, FriendService } from '../services/friendService.js';

type Env = { Variables: AuthVariables };

export function friendRoutes(deps: {
  auth: AuthProvider;
  friends: FriendService;
  limiter: Limiter;
}) {
  const app = new Hono<Env>();
  const auth = requireAuth(deps.auth);
  const { friends } = deps;

  const answer = (c: Context<Env>, outcome: FriendOutcome) =>
    'error' in outcome ? ruleError(c, outcome.error) : c.json(outcome);
  const uuid = z.uuid();

  app.get('/', auth, async (c) => c.json(await friends.friends(c.get('userId'))));
  app.get('/requests', auth, async (c) => c.json(await friends.requests(c.get('userId'))));

  app.post('/requests', auth, deps.limiter.perUser('friendRequest'), async (c) => {
    const body = friendRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return ruleError(c, 'invalid_request');
    return answer(c, await friends.send(c.get('userId'), body.data.username));
  });

  for (const action of ['accept', 'reject'] as const) {
    app.post(`/requests/:id/${action}`, auth, async (c) => {
      const id = uuid.safeParse(c.req.param('id'));
      if (!id.success) return ruleError(c, 'not_found');
      return answer(c, await friends.answer(c.get('userId'), id.data, action));
    });
  }

  app.delete('/requests/:id', auth, async (c) => {
    const id = uuid.safeParse(c.req.param('id'));
    if (!id.success) return ruleError(c, 'not_found');
    return answer(c, await friends.answer(c.get('userId'), id.data, 'cancel'));
  });

  app.delete('/:userId', auth, async (c) => {
    const id = uuid.safeParse(c.req.param('userId'));
    if (!id.success) return ruleError(c, 'not_found');
    return answer(c, await friends.remove(c.get('userId'), id.data));
  });

  return app;
}
