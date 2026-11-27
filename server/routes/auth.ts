import { Hono } from 'hono';
import type { Context } from 'hono';
import { registerRequestSchema } from '../../shared/protocol.js';
import type { RegisterResponse } from '../../shared/protocol.js';
import { internalEmail, validatePassword, validateUsername } from '../../shared/username.js';
import type { AuthProvider } from '../auth/provider.js';
import { findProfileByUsername, insertProfile } from '../db/profilesRepo.js';
import type { Db } from '../db/types.js';
import { apiError } from '../errors.js';
import { toUserDto } from '../profileDto.js';
import { clientKey, tooMany } from '../rateLimit.js';
import type { Limiter } from '../rateLimit.js';

const taken = (c: Context) => apiError(c, 409, 'username_taken', 'Username already taken');
const weak = (c: Context) => apiError(c, 400, 'weak_password', 'Weak password');

export function authRoutes(deps: { db: Db; auth: AuthProvider; limiter: Limiter }): Hono {
  const app = new Hono();

  app.post('/register', async (c) => {
    const body = registerRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return apiError(c, 400, 'invalid_request', 'Invalid body');
    const { username, password } = body.data;

    if (validateUsername(username)) return apiError(c, 400, 'invalid_username', 'Invalid username');
    if (validatePassword(password)) return weak(c);
    if (await findProfileByUsername(deps.db, username)) return taken(c);

    // The limit counts accounts: the place is taken before creating and given back on failure.
    const address = await clientKey(c);
    if (address !== null) {
      await deps.limiter.purge();
      if (!(await deps.limiter.take('register', address))) return tooMany(c);
    }
    const giveBack = async () => {
      if (address !== null) await deps.limiter.refund('register', address);
    };

    const created = await deps.auth.createUser(internalEmail(username), password);
    if (!created.ok) {
      await giveBack();
      if (created.reason === 'exists') return taken(c);
      if (created.reason === 'weak_password') return weak(c);
      return apiError(c, 500, 'internal_error', 'Could not create the account');
    }

    // Two steps that must go together: if the profile fails, undo the account.
    let profile;
    try {
      profile = await insertProfile(deps.db, { id: created.id, username });
    } catch (error) {
      await giveBack();
      await deps.auth.deleteUser(created.id);
      throw error;
    }
    if (!profile) {
      await giveBack();
      await deps.auth.deleteUser(created.id);
      return taken(c);
    }

    const response: RegisterResponse = { user: toUserDto(profile) };
    return c.json(response, 201);
  });

  return app;
}
