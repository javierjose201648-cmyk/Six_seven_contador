/**
 * Temporary, development only (Plan 04): a match without queue or invitations, to try the battle.
 * Mounted only when ENABLE_DEV_ROUTES is on, never in production.
 */
import { Hono } from 'hono';
import { devMatchRequestSchema } from '../../shared/protocol.js';
import type { DevMatchResponse } from '../../shared/protocol.js';
import type { AuthProvider } from '../auth/provider.js';
import { requireAuth } from '../auth/verify.js';
import type { AuthVariables } from '../auth/verify.js';
import { findProfileByUsername } from '../db/profilesRepo.js';
import type { Db } from '../db/types.js';
import { apiError } from '../errors.js';
import type { MatchService } from '../services/matchService.js';

export function devRoutes(deps: { db: Db; auth: AuthProvider; matches: MatchService }) {
  const app = new Hono<{ Variables: AuthVariables }>();

  app.post('/match', requireAuth(deps.auth), async (c) => {
    const body = devMatchRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return apiError(c, 400, 'invalid_request', 'Invalid body');
    const opponent = await findProfileByUsername(deps.db, body.data.opponent);
    if (!opponent) return apiError(c, 404, 'not_found', 'User not found');
    const userId = c.get('userId');
    if (opponent.id === userId) return apiError(c, 400, 'invalid_request', 'That is you');
    const matchId = await deps.matches.create(userId, opponent.id, 'random');
    if (!matchId) return apiError(c, 409, 'match_busy', 'Already in a match');
    const response: DevMatchResponse = { matchId };
    return c.json(response, 201);
  });

  return app;
}
