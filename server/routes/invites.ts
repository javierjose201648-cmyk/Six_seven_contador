import { Hono } from 'hono';
import { z } from 'zod';
import { createInviteSchema } from '../../shared/protocol.js';
import type { AuthProvider } from '../auth/provider.js';
import { requireAuth } from '../auth/verify.js';
import type { AuthVariables } from '../auth/verify.js';
import type { Limiter } from '../rateLimit.js';
import { ruleError } from '../errors.js';
import type { InviteService } from '../services/inviteService.js';

export function inviteRoutes(deps: {
  auth: AuthProvider;
  invites: InviteService;
  limiter: Limiter;
}) {
  const app = new Hono<{ Variables: AuthVariables }>();
  const auth = requireAuth(deps.auth);
  const { invites } = deps;
  const uuid = z.uuid();

  app.get('/', auth, async (c) => c.json(await invites.list(c.get('userId'))));

  app.post('/', auth, deps.limiter.perUser('invite'), async (c) => {
    const body = createInviteSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return ruleError(c, 'invalid_request');
    const result = await invites.create(c.get('userId'), body.data.toUserId);
    return 'error' in result ? ruleError(c, result.error) : c.json(result, 201);
  });

  app.post('/:id/accept', auth, async (c) => {
    const id = uuid.safeParse(c.req.param('id'));
    if (!id.success) return ruleError(c, 'not_found');
    const result = await invites.accept(c.get('userId'), id.data);
    return 'error' in result ? ruleError(c, result.error) : c.json(result, 201);
  });

  app.post('/:id/decline', auth, async (c) => {
    const id = uuid.safeParse(c.req.param('id'));
    if (!id.success) return ruleError(c, 'not_found');
    const result = await invites.close(c.get('userId'), id.data, 'decline');
    return 'error' in result ? ruleError(c, result.error) : c.json(result);
  });

  app.delete('/:id', auth, async (c) => {
    const id = uuid.safeParse(c.req.param('id'));
    if (!id.success) return ruleError(c, 'not_found');
    const result = await invites.close(c.get('userId'), id.data, 'cancel');
    return 'error' in result ? ruleError(c, result.error) : c.json(result);
  });

  return app;
}
