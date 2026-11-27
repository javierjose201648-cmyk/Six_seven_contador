import { and, desc, eq, inArray, lte, or, sql } from 'drizzle-orm';
import type { QueueEntry } from '../../shared/queueRules.js';
import { QUEUE_LOCK_KEY } from '../config.js';
import { matches, queueEntries } from './schema.js';
import type { Db } from './types.js';

const toEntry = (row: typeof queueEntries.$inferSelect): QueueEntry => ({
  userId: row.userId,
  joinedAt: row.joinedAt.getTime(),
  lastSeenAt: row.lastSeenAt.getTime(),
  lastOpponentId: row.lastOpponentId,
});

const toRow = (entry: QueueEntry) => ({
  userId: entry.userId,
  joinedAt: new Date(entry.joinedAt),
  lastSeenAt: new Date(entry.lastSeenAt),
  lastOpponentId: entry.lastOpponentId,
});

/**
 * One lock for the whole queue until the transaction ends, so two people joining at once cannot be
 * paired with the same third one.
 */
export async function lockQueue(tx: Db): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(${QUEUE_LOCK_KEY})`);
}

export async function allEntries(db: Db): Promise<QueueEntry[]> {
  return (await db.select().from(queueEntries)).map(toEntry);
}

export async function saveEntry(db: Db, entry: QueueEntry): Promise<void> {
  const row = toRow(entry);
  await db
    .insert(queueEntries)
    .values(row)
    .onConflictDoUpdate({ target: queueEntries.userId, set: row });
}

export async function removeEntries(db: Db, userIds: readonly string[]): Promise<void> {
  if (userIds.length === 0) return;
  await db.delete(queueEntries).where(inArray(queueEntries.userId, [...userIds]));
}

/** Removes whoever was last seen at `limit` or before. */
export async function removeSeenUntil(db: Db, limit: number): Promise<void> {
  await db.delete(queueEntries).where(lte(queueEntries.lastSeenAt, new Date(limit)));
}

/** Who I played in my latest random match, to avoid repeating. */
export async function lastRandomOpponent(db: Db, userId: string): Promise<string | null> {
  const rows = await db
    .select({ first: matches.player1Id, second: matches.player2Id })
    .from(matches)
    .where(
      and(
        eq(matches.mode, 'random'),
        or(eq(matches.player1Id, userId), eq(matches.player2Id, userId)),
      ),
    )
    .orderBy(desc(matches.createdAt))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return row.first === userId ? row.second : row.first;
}
