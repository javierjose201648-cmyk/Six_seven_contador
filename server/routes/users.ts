import { Hono } from 'hono';
import type { MeResponse, PublicProfileDto } from '../../shared/protocol.js';
import type { AuthProvider } from '../auth/provider.js';
import { requireAuth } from '../auth/verify.js';
import type { AuthVariables } from '../auth/verify.js';
import { findProfileById, findProfileByUsername } from '../db/profilesRepo.js';
import type { Db } from '../db/types.js';
import { apiError } from '../errors.js';
import { toUserDto } from '../profileDto.js';
import type { MatchService } from '../services/matchService.js';

export function userRoutes(deps: {
  db: Db;
  auth: AuthProvider;
  matches: MatchService;
  devTools: boolean;
}) {
  const app = new Hono<{ Variables: AuthVariables }>();
  const auth = requireAuth(deps.auth);

  app.get('/me', auth, async (c) => {
    // First the match: closing an expired one changes the record read next.
    const matchId = await deps.matches.activeMatchId(c.get('userId'));
    const profile = await findProfileById(deps.db, c.get('userId'));
    if (!profile) return apiError(c, 404, 'not_found', 'Profile not found');
    const response: MeResponse = {
      user: toUserDto(profile),
      activeMatch: matchId ? { id: matchId } : null,
      devTools: deps.devTools,
    };
    return c.json(response);
  });

  app.get('/users/:username', auth, async (c) => {
    const profile = await findProfileByUsername(deps.db, c.req.param('username'));
    if (!profile) return apiError(c, 404, 'not_found', 'User not found');
    const response: PublicProfileDto = {
      id: profile.id,
      username: profile.username,
      wins: profile.wins,
      losses: profile.losses,
      draws: profile.draws,
      createdAt: profile.createdAt.toISOString(),
    };
    return c.json(response);
  });

  return app;
}
