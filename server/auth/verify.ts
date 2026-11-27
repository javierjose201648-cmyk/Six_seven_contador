import type { MiddlewareHandler } from 'hono';
import { BEARER_PREFIX } from '../config.js';
import { apiError } from '../errors.js';
import type { AuthProvider } from './provider.js';

export type AuthVariables = { userId: string };

/** Reads `Authorization: Bearer <token>` and stores the user id in the context. */
export function requireAuth(auth: AuthProvider): MiddlewareHandler<{ Variables: AuthVariables }> {
  return async (c, next) => {
    const header = c.req.header('Authorization') ?? '';
    const token = header.startsWith(BEARER_PREFIX) ? header.slice(BEARER_PREFIX.length).trim() : '';
    const userId = token ? await auth.verifyToken(token) : null;
    if (!userId) return apiError(c, 401, 'unauthorized', 'Sign in first');
    c.set('userId', userId);
    return next();
  };
}
