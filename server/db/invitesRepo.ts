import { and, desc, eq, inArray, lte, or } from 'drizzle-orm';
import type { Invite, InviteStatus } from '../../shared/inviteRules.js';
import type { InviteDto } from '../../shared/protocol.js';
import { battleInvites, profiles } from './schema.js';
import type { Db } from './types.js';

type Row = typeof battleInvites.$inferSelect;

const toInvite = (row: Row): Invite => ({
  id: row.id,
  fromUserId: row.fromUserId,
  toUserId: row.toUserId,
  status: row.status,
  expiresAt: row.expiresAt.getTime(),
});

const pending = eq(battleInvites.status, 'pending');
const involves = (ids: readonly string[]) =>
  or(inArray(battleInvites.fromUserId, [...ids]), inArray(battleInvites.toUserId, [...ids]));

/** `lock`: until the transaction ends, so two answers never both count. */
export async function findInvite(db: Db, id: string, lock = false): Promise<Invite | null> {
  const query = db.select().from(battleInvites).where(eq(battleInvites.id, id));
  const rows = await (lock ? query.for('update') : query);
  return rows[0] ? toInvite(rows[0]) : null;
}

/** The pending invitation `fromId` sent, to `toId` or to anybody. */
export async function pendingSent(db: Db, fromId: string, toId?: string): Promise<Invite | null> {
  const rows = await db
    .select()
    .from(battleInvites)
    .where(
      and(
        eq(battleInvites.fromUserId, fromId),
        toId === undefined ? undefined : eq(battleInvites.toUserId, toId),
        pending,
      ),
    )
    .limit(1);
  return rows[0] ? toInvite(rows[0]) : null;
}

/** Pending invitations from or to `userId`, newest first. */
export async function pendingOf(db: Db, userId: string): Promise<Invite[]> {
  const rows = await db
    .select()
    .from(battleInvites)
    .where(and(involves([userId]), pending))
    .orderBy(desc(battleInvites.createdAt));
  return rows.map(toInvite);
}

export async function insertInvite(
  tx: Db,
  input: { fromId: string; toId: string; expiresAt: number; createdAt: number },
): Promise<Invite> {
  const rows = await tx
    .insert(battleInvites)
    .values({
      fromUserId: input.fromId,
      toUserId: input.toId,
      status: 'pending',
      expiresAt: new Date(input.expiresAt),
      createdAt: new Date(input.createdAt),
    })
    .returning();
  return toInvite(rows[0]!);
}

export async function closeInvite(
  tx: Db,
  id: string,
  status: InviteStatus,
  matchId: string | null = null,
): Promise<void> {
  await tx.update(battleInvites).set({ status, matchId }).where(eq(battleInvites.id, id));
}

/** Writes down the expiry of the overdue invitations of these users; returns the ones it closed. */
export async function expireInvites(db: Db, ids: readonly string[], now: number) {
  const rows = await db
    .update(battleInvites)
    .set({ status: 'expired' })
    .where(and(involves(ids), pending, lte(battleInvites.expiresAt, new Date(now))))
    .returning();
  return rows.map(toInvite);
}

/** Closes every pending invitation these users sent or received; returns them. */
export async function cancelInvitesOf(tx: Db, ids: readonly string[]): Promise<Invite[]> {
  const rows = await tx
    .update(battleInvites)
    .set({ status: 'cancelled' })
    .where(and(involves(ids), pending))
    .returning();
  return rows.map(toInvite);
}

/** The wire form: with the names of both. */
export async function describeInvites(db: Db, invites: readonly Invite[]): Promise<InviteDto[]> {
  if (invites.length === 0) return [];
  const ids = [...new Set(invites.flatMap((i) => [i.fromUserId, i.toUserId]))];
  const rows = await db
    .select({ id: profiles.id, username: profiles.username })
    .from(profiles)
    .where(inArray(profiles.id, ids));
  const user = (id: string) => rows.find((row) => row.id === id)!;
  return invites.map((invite) => ({
    id: invite.id,
    from: user(invite.fromUserId),
    to: user(invite.toUserId),
    expiresAt: invite.expiresAt,
  }));
}
