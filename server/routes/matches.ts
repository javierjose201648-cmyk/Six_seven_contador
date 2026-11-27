import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import type { PlayerEvent } from '../../shared/matchMachine.js';
import { finalRequestSchema, scoreRequestSchema } from '../../shared/protocol.js';
import type { AuthProvider } from '../auth/provider.js';
import { requireAuth } from '../auth/verify.js';
import type { AuthVariables } from '../auth/verify.js';
import type { Limiter } from '../rateLimit.js';
import { apiError } from '../errors.js';
import type { MatchService } from '../services/matchService.js';

type Env = { Variables: AuthVariables };

export function matchRoutes(deps: {
  auth: AuthProvider;
  matches: MatchService;
  limiter: Limiter;
}) {
  const app = new Hono<Env>();
  const auth = requireAuth(deps.auth);

  /** Every route answers the match as the player now sees it; late events change nothing. */
  const answer = async (c: Context<Env>, event: PlayerEvent | null) => {
    const id = z.uuid().safeParse(c.req.param('id'));
    const userId = c.get('userId');
    const match = !id.success
      ? null
      : event
        ? await deps.matches.handle(id.data, userId, event)
        : await deps.matches.get(id.data, userId);
    // Somebody else's match looks the same as one that does not exist.
    return match ? c.json(match) : apiError(c, 404, 'not_found', 'Match not found');
  };

  const body = async (c: Context): Promise<unknown> => c.req.json().catch(() => null);
  const invalid = (c: Context) => apiError(c, 400, 'invalid_request', 'Invalid body');

  app.get('/:id', auth, (c) => answer(c, null));
  app.post('/:id/ready', auth, (c) => answer(c, { type: 'ready' }));
  app.post('/:id/leave', auth, (c) => answer(c, { type: 'leave' }));
  app.post('/:id/score', auth, deps.limiter.perUser('score'), async (c) => {
    const data = scoreRequestSchema.safeParse(await body(c));
    return data.success ? answer(c, { type: 'score', ...data.data }) : invalid(c);
  });
  app.post('/:id/final', auth, async (c) => {
    const data = finalRequestSchema.safeParse(await body(c));
    return data.success ? answer(c, { type: 'final', ...data.data }) : invalid(c);
  });

  return app;
}
