/**
 * Battle invitations between friends (Plan 05 A). Loads, asks shared/inviteRules.ts, saves and, once
 * committed, sends the notices. Whatever may create a match takes its locks in the same order: queue,
 * then both profiles, then invitations.
 */
import { answerInvite, decideCreate, statusAt } from '../../shared/inviteRules.js';
import type { CreateInviteError, Invite } from '../../shared/inviteRules.js';
import type {
  AcceptInviteResponse,
  CreateInviteResponse,
  InviteDto,
  InvitesResponse,
  UserNotice,
} from '../../shared/protocol.js';
import { areFriends, lockUsers } from '../db/friendsRepo.js';
import * as repo from '../db/invitesRepo.js';
import { findActiveMatchId } from '../db/matchesRepo.js';
import { findProfileById } from '../db/profilesRepo.js';
import { lockQueue, removeEntries } from '../db/queueRepo.js';
import type { Db } from '../db/types.js';
import type { Notifier } from '../realtime/notify.js';
import type { CreatedMatch, MatchService } from './matchService.js';

export type InviteError = CreateInviteError | 'not_found' | 'invite_gone';
type Failure = { error: InviteError };

type Started = { created: CreatedMatch } | Failure;

type Creating = Started | { invite: Invite; isNew: boolean };

export function createInviteService(deps: {
  db: Db;
  notifier: Notifier;
  matches: MatchService;
  now: () => number;
}) {
  const { db, notifier, matches, now } = deps;

  const describe = async (invite: Invite): Promise<InviteDto> =>
    (await repo.describeInvites(db, [invite]))[0]!;

  const tell = async (
    userId: string,
    type: Extract<UserNotice, { invite: InviteDto }>['type'],
    invite: Invite,
  ) => notifier.toUser(userId, { type, invite: await describe(invite) });

  /** Applies the deadlines of both players' matches, which may close them. */
  const settle = async (ids: readonly string[]) => {
    for (const id of ids) await matches.activeMatchId(id);
  };

  /** Inside a transaction that holds the queue and both profiles. */
  async function startMatch(tx: Db, invite: Invite): Promise<Started> {
    // Closed first: creating the match cancels every invitation still pending.
    await repo.closeInvite(tx, invite.id, 'accepted');
    const created = await matches.insert(tx, [invite.fromUserId, invite.toUserId], 'friend', null);
    if (!created) {
      await repo.closeInvite(tx, invite.id, 'cancelled');
      return { error: 'match_busy' };
    }
    await repo.closeInvite(tx, invite.id, 'accepted', created.row.id);
    return { created };
  }

  async function started(created: CreatedMatch): Promise<AcceptInviteResponse> {
    await matches.announce(created);
    return { matched: { id: created.row.id } };
  }

  async function create(me: string, toId: string): Promise<CreateInviteResponse | Failure> {
    if (!(await findProfileById(db, toId))) return { error: 'not_found' };
    await settle([me, toId]);

    const result = await db.transaction(async (tx): Promise<Creating> => {
      await lockQueue(tx);
      await lockUsers(tx, [me, toId]);
      const t = now();
      await repo.expireInvites(tx, [me], t);
      const decision = decideCreate(
        {
          fromId: me,
          toId,
          areFriends: await areFriends(tx, me, toId),
          fromInMatch: (await findActiveMatchId(tx, me)) !== null,
          toInMatch: (await findActiveMatchId(tx, toId)) !== null,
          sent: await repo.pendingSent(tx, me),
          received: await repo.pendingSent(tx, toId, me),
        },
        t,
      );
      switch (decision.action) {
        case 'reject':
          return { error: decision.error };
        case 'existing':
          return { invite: (await repo.findInvite(tx, decision.inviteId))!, isNew: false };
        case 'accept':
          return startMatch(tx, (await repo.findInvite(tx, decision.inviteId, true))!);
        case 'create': {
          // Waiting for a friend is not waiting in the random queue.
          await removeEntries(tx, [me]);
          const invite = await repo.insertInvite(tx, {
            fromId: me,
            toId,
            expiresAt: decision.expiresAt,
            createdAt: t,
          });
          return { invite, isNew: true };
        }
      }
    });

    if ('error' in result) return result;
    if ('created' in result) return started(result.created);
    if (result.isNew) await tell(toId, 'battle.inviteReceived', result.invite);
    return { invite: await describe(result.invite) };
  }

  async function accept(me: string, inviteId: string): Promise<AcceptInviteResponse | Failure> {
    const known = await repo.findInvite(db, inviteId);
    if (!known || known.toUserId !== me) return { error: 'not_found' };
    await settle([known.fromUserId, me]);

    const result = await db.transaction(async (tx): Promise<Started> => {
      await lockQueue(tx);
      await lockUsers(tx, [known.fromUserId, me]);
      // Gone if the sender deleted their account meanwhile.
      const invite = await repo.findInvite(tx, inviteId, true);
      if (!invite) return { error: 'not_found' };
      const decision = answerInvite(invite, me, 'accept', now());
      return 'error' in decision ? decision : startMatch(tx, invite);
    });

    return 'error' in result ? result : started(result.created);
  }

  /** Decline (the invited one) or cancel (the one who invited). */
  async function close(
    me: string,
    inviteId: string,
    answer: 'decline' | 'cancel',
  ): Promise<{ ok: true } | Failure> {
    // One row lock and nothing else: it cannot deadlock.
    const result = await db.transaction(async (tx): Promise<{ invite: Invite } | Failure> => {
      const invite = await repo.findInvite(tx, inviteId, true);
      if (!invite) return { error: 'not_found' };
      const decision = answerInvite(invite, me, answer, now());
      if ('error' in decision) return decision;
      await repo.closeInvite(tx, inviteId, decision.status);
      return { invite };
    });

    if ('error' in result) return result;
    const { invite } = result;
    if (answer === 'decline') await tell(invite.fromUserId, 'battle.inviteDeclined', invite);
    else await tell(invite.toUserId, 'battle.inviteCancelled', invite);
    return { ok: true };
  }

  /** My pending invitations. Overdue ones are written down and the other person is told. */
  async function list(me: string): Promise<InvitesResponse> {
    const t = now();
    for (const invite of await repo.expireInvites(db, [me], t)) {
      const other = invite.fromUserId === me ? invite.toUserId : invite.fromUserId;
      await tell(other, 'battle.inviteExpired', invite);
    }
    const alive = (await repo.pendingOf(db, me)).filter((i) => statusAt(i, t) === 'pending');
    const described = await repo.describeInvites(db, alive);
    return {
      incoming: described.filter((invite) => invite.to.id === me),
      outgoing: described.find((invite) => invite.from.id === me) ?? null,
    };
  }

  return { create, accept, close, list };
}

export type InviteService = ReturnType<typeof createInviteService>;
