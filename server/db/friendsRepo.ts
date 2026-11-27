import { and, asc, count, desc, eq, inArray, like, ne, or } from 'drizzle-orm';
import type { FriendDto, FriendRequestsResponse } from '../../shared/protocol.js';
import { friendRequests, friendships, profiles } from './schema.js';
import type { Db } from './types.js';

const friendColumns = { id: profiles.id, username: profiles.username, wins: profiles.wins };

/** The order a friendship is stored in; uuids compare the same as their lowercase text. */
const ordered = (a: string, b: string) =>
  a < b ? { userLowId: a, userHighId: b } : { userLowId: b, userHighId: a };

const isPair = (a: string, b: string) => {
  const { userLowId, userHighId } = ordered(a, b);
  return and(eq(friendships.userLowId, userLowId), eq(friendships.userHighId, userHighId));
};

const between = (a: string, b: string) =>
  or(
    and(eq(friendRequests.fromUserId, a), eq(friendRequests.toUserId, b)),
    and(eq(friendRequests.fromUserId, b), eq(friendRequests.toUserId, a)),
  );

/**
 * Locks both profiles (always in id order) until the transaction ends, so two actions about the same
 * people wait for each other.
 */
export async function lockUsers(tx: Db, ids: readonly string[]): Promise<void> {
  await tx
    .select({ id: profiles.id })
    .from(profiles)
    .where(inArray(profiles.id, [...ids]))
    .orderBy(profiles.id)
    .for('update');
}

export async function areFriends(db: Db, a: string, b: string): Promise<boolean> {
  const rows = await db.select().from(friendships).where(isPair(a, b)).limit(1);
  return rows.length > 0;
}

export async function friendIds(db: Db, userId: string): Promise<string[]> {
  const rows = await db
    .select()
    .from(friendships)
    .where(or(eq(friendships.userLowId, userId), eq(friendships.userHighId, userId)));
  return rows.map((row) => (row.userLowId === userId ? row.userHighId : row.userLowId));
}

export async function listFriends(db: Db, userId: string): Promise<FriendDto[]> {
  const ids = await friendIds(db, userId);
  if (ids.length === 0) return [];
  return db
    .select(friendColumns)
    .from(profiles)
    .where(inArray(profiles.id, ids))
    .orderBy(asc(profiles.usernameLower));
}

export async function insertFriendship(tx: Db, a: string, b: string): Promise<void> {
  await tx.insert(friendships).values(ordered(a, b)).onConflictDoNothing();
}

export async function deleteFriendship(tx: Db, a: string, b: string): Promise<void> {
  await tx.delete(friendships).where(isPair(a, b));
}

export async function findRequest(db: Db, id: string) {
  const rows = await db.select().from(friendRequests).where(eq(friendRequests.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function pendingBetween(db: Db, a: string, b: string) {
  const rows = await db
    .select()
    .from(friendRequests)
    .where(and(between(a, b), eq(friendRequests.status, 'pending')))
    .limit(1);
  return rows[0] ?? null;
}

/** When `toId` last rejected a request of `fromId`, or null. */
export async function lastRejection(db: Db, fromId: string, toId: string): Promise<number | null> {
  const rows = await db
    .select({ at: friendRequests.respondedAt })
    .from(friendRequests)
    .where(
      and(
        eq(friendRequests.fromUserId, fromId),
        eq(friendRequests.toUserId, toId),
        eq(friendRequests.status, 'rejected'),
      ),
    )
    .orderBy(desc(friendRequests.respondedAt))
    .limit(1);
  return rows[0]?.at?.getTime() ?? null;
}

export async function countPendingSent(db: Db, userId: string): Promise<number> {
  const rows = await db
    .select({ n: count() })
    .from(friendRequests)
    .where(and(eq(friendRequests.fromUserId, userId), eq(friendRequests.status, 'pending')));
  return rows[0]!.n;
}

export async function insertRequest(tx: Db, fromId: string, toId: string, now: number) {
  const rows = await tx
    .insert(friendRequests)
    .values({ fromUserId: fromId, toUserId: toId, status: 'pending', createdAt: new Date(now) })
    .returning();
  return rows[0]!;
}

export async function closeRequest(
  tx: Db,
  id: string,
  status: 'accepted' | 'rejected' | 'cancelled',
  now: number,
): Promise<void> {
  await tx
    .update(friendRequests)
    .set({ status, respondedAt: new Date(now) })
    .where(eq(friendRequests.id, id));
}

/** My pending requests in both directions, newest first, with the other person. */
export async function pendingRequests(db: Db, userId: string): Promise<FriendRequestsResponse> {
  const list = (mine: 'fromUserId' | 'toUserId', other: 'fromUserId' | 'toUserId') =>
    db
      .select({ id: friendRequests.id, user: friendColumns })
      .from(friendRequests)
      .innerJoin(profiles, eq(profiles.id, friendRequests[other]))
      .where(and(eq(friendRequests[mine], userId), eq(friendRequests.status, 'pending')))
      .orderBy(desc(friendRequests.createdAt));
  return {
    incoming: await list('toUserId', 'fromUserId'),
    outgoing: await list('fromUserId', 'toUserId'),
  };
}

/** Users whose name starts with `prefix`, other than me. */
export async function searchUsers(
  db: Db,
  userId: string,
  prefix: string,
  limit: number,
): Promise<FriendDto[]> {
  // `_` and `%` are wildcards in LIKE, and names may carry `_`.
  const pattern = `${prefix.toLowerCase().replace(/[\\%_]/g, '\\$&')}%`;
  return db
    .select(friendColumns)
    .from(profiles)
    .where(and(like(profiles.usernameLower, pattern), ne(profiles.id, userId)))
    .orderBy(asc(profiles.usernameLower))
    .limit(limit);
}
