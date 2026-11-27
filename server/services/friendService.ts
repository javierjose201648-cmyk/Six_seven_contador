/**
 * Friends (Plan 02): locks both users, loads how they stand, asks shared/friendRules.ts, saves and,
 * once committed, sends the notice.
 */
import { decideFriend, relationOf } from '../../shared/friendRules.js';
import type { FriendAction, FriendError, Relation } from '../../shared/friendRules.js';
import type {
  FriendRequestsResponse,
  FriendsResponse,
  SearchResponse,
  UserNotice,
} from '../../shared/protocol.js';
import { FRIEND_LIMITS, SEARCH_MAX_RESULTS } from '../config.js';
import * as repo from '../db/friendsRepo.js';
import { findProfileById, findProfileByUsername } from '../db/profilesRepo.js';
import type { Db } from '../db/types.js';
import type { Notifier } from '../realtime/notify.js';

export type FriendOutcome = { relation: Relation } | { error: FriendError };

/** What the other one has to be told, if anything. */
type Told =
  | { type: 'received'; requestId: string }
  | { type: 'accepted' }
  | { type: 'removed' };

type Applied = { relation: Relation; told?: Told } | { error: FriendError };

export function createFriendService(deps: { db: Db; notifier: Notifier; now: () => number }) {
  const { db, notifier, now } = deps;

  const friendDto = async (id: string) => {
    const { username, wins } = (await findProfileById(db, id))!;
    return { id, username, wins };
  };

  async function noticeFor(me: string, told: Told): Promise<UserNotice> {
    if (told.type === 'removed') return { type: 'friend.removed', userId: me };
    if (told.type === 'accepted') {
      return { type: 'friend.requestAccepted', friend: await friendDto(me) };
    }
    const request = { id: told.requestId, user: await friendDto(me) };
    return { type: 'friend.requestReceived', request };
  }

  /** Applies one action of `me` towards `other`. */
  async function act(me: string, other: string, action: FriendAction): Promise<FriendOutcome> {
    const result = await db.transaction(async (tx): Promise<Applied> => {
      await repo.lockUsers(tx, [me, other]);
      const pending = await repo.pendingBetween(tx, me, other);
      const relation = relationOf({
        me,
        other,
        areFriends: await repo.areFriends(tx, me, other),
        pendingFrom: pending?.fromUserId ?? null,
      });
      const t = now();
      const decision = decideFriend(
        relation,
        action,
        {
          now: t,
          rejectedAt: await repo.lastRejection(tx, me, other),
          myFriends: (await repo.friendIds(tx, me)).length,
          theirFriends: (await repo.friendIds(tx, other)).length,
          myPendingSent: await repo.countPendingSent(tx, me),
        },
        FRIEND_LIMITS,
      );
      if ('error' in decision) return { error: decision.error };

      switch (decision.effect) {
        case 'create': {
          const request = await repo.insertRequest(tx, me, other, t);
          return { relation: 'outgoing', told: { type: 'received', requestId: request.id } };
        }
        case 'accept':
          await repo.closeRequest(tx, pending!.id, 'accepted', t);
          await repo.insertFriendship(tx, me, other);
          return { relation: 'friends', told: { type: 'accepted' } };
        // A rejection is not announced: the request just disappears.
        case 'reject':
          await repo.closeRequest(tx, pending!.id, 'rejected', t);
          return { relation: 'none' };
        case 'cancel':
          await repo.closeRequest(tx, pending!.id, 'cancelled', t);
          return { relation: 'none' };
        case 'remove':
          await repo.deleteFriendship(tx, me, other);
          return { relation: 'none', told: { type: 'removed' } };
        case 'none':
          return { relation };
      }
    });

    if ('error' in result) return result;
    if (result.told) await notifier.toUser(other, await noticeFor(me, result.told));
    return { relation: result.relation };
  }

  return {
    async send(me: string, username: string): Promise<FriendOutcome> {
      const other = await findProfileByUsername(db, username);
      return other ? act(me, other.id, 'send') : { error: 'not_found' };
    },

    /** Only the one who received it accepts or rejects; only the sender cancels. */
    async answer(
      me: string,
      requestId: string,
      action: 'accept' | 'reject' | 'cancel',
    ): Promise<FriendOutcome> {
      const request = await repo.findRequest(db, requestId);
      const [mine, theirs] =
        action === 'cancel'
          ? [request?.fromUserId, request?.toUserId]
          : [request?.toUserId, request?.fromUserId];
      return mine === me ? act(me, theirs!, action) : { error: 'not_found' };
    },

    remove: (me: string, other: string) => act(me, other, 'remove'),

    async friends(me: string): Promise<FriendsResponse> {
      return { friends: await repo.listFriends(db, me) };
    },

    requests: (me: string): Promise<FriendRequestsResponse> => repo.pendingRequests(db, me),

    async search(me: string, prefix: string): Promise<SearchResponse> {
      const found = await repo.searchUsers(db, me, prefix, SEARCH_MAX_RESULTS);
      const friends = new Set(await repo.friendIds(db, me));
      const { incoming, outgoing } = await repo.pendingRequests(db, me);
      const users = found.map((user) => {
        const received = incoming.find((r) => r.user.id === user.id);
        const sent = outgoing.find((r) => r.user.id === user.id);
        const relation = relationOf({
          me,
          other: user.id,
          areFriends: friends.has(user.id),
          pendingFrom: received ? user.id : sent ? me : null,
        });
        return { ...user, relation, requestId: (received ?? sent)?.id ?? null };
      });
      return { users };
    },
  };
}

export type FriendService = ReturnType<typeof createFriendService>;
