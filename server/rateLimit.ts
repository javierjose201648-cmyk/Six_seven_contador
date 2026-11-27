/** Limits against spam (Plan 08 §4). */
import type { Context, MiddlewareHandler } from 'hono';
import type { AuthVariables } from './auth/verify.js';
import { RATE_LIMITS } from './config.js';
import type { RateRule } from './config.js';
import { countHit, deleteWindowsBefore, uncountHit } from './db/rateLimitsRepo.js';
import type { Db } from './db/types.js';
import { apiError } from './errors.js';

export type LimitName = keyof typeof RATE_LIMITS;

const LONGEST_WINDOW_MS = Math.max(...Object.values(RATE_LIMITS).map((rule) => rule.windowMs));

export const tooMany = (c: Context) => apiError(c, 429, 'rate_limited', 'Too many requests');

export function createLimiter(db: Db, now: () => number) {
  /** Counts one more action of `who`; false when it is one too many. */
  const take = async (name: LimitName, who: string): Promise<boolean> => {
    const rule: RateRule = RATE_LIMITS[name];
    return (await countHit(db, `${name}:${who}`, rule.windowMs, now())) <= rule.limit;
  };
  return {
    take,
    /** For what was counted and then did not happen. */
    refund: (name: LimitName, who: string) => uncountHit(db, `${name}:${who}`),
    purge: () => deleteWindowsBefore(db, now() - LONGEST_WINDOW_MS),
    /** After `requireAuth`: limits the signed-in user. */
    perUser(name: LimitName): MiddlewareHandler<{ Variables: AuthVariables }> {
      return async (c, next) => ((await take(name, c.get('userId'))) ? next() : tooMany(c));
    },
  };
}

export type Limiter = ReturnType<typeof createLimiter>;

/**
 * The visitor's address, hashed so that it is never stored. Vercel writes these headers itself (a
 * client cannot forge them); without them (local development) there is nobody to tell apart.
 */
export async function clientKey(c: Context): Promise<string | null> {
  const address =
    c.req.header('x-real-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
  if (!address) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(address));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
