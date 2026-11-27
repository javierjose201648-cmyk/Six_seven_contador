import { eq, lt, sql } from 'drizzle-orm';
import { rateLimits } from './schema.js';
import type { Db } from './types.js';

/**
 * Adds one to the counter of `key` and returns it. A window starts with the first hit and lasts
 * `windowMs`. A single statement, so requests that arrive together are all counted.
 */
export async function countHit(
  db: Db,
  key: string,
  windowMs: number,
  now: number,
): Promise<number> {
  const limit = new Date(now - windowMs).toISOString();
  const over = sql`${rateLimits.windowStart} <= ${limit}::timestamptz`;
  const started = sql`${new Date(now).toISOString()}::timestamptz`;
  const rows = await db
    .insert(rateLimits)
    .values({ key, windowStart: new Date(now), count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${over} then 1 else ${rateLimits.count} + 1 end`,
        windowStart: sql`case when ${over} then ${started} else ${rateLimits.windowStart} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return rows[0]!.count;
}

export async function uncountHit(db: Db, key: string): Promise<void> {
  await db
    .update(rateLimits)
    .set({ count: sql`greatest(${rateLimits.count} - 1, 0)` })
    .where(eq(rateLimits.key, key));
}

/** Forgets the windows that started before `limit`. */
export async function deleteWindowsBefore(db: Db, limit: number): Promise<void> {
  await db.delete(rateLimits).where(lt(rateLimits.windowStart, new Date(limit)));
}
