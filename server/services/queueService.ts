/**
 * The random battle queue (Plan 05 B). There is no server running: pairing happens inside whichever
 * request arrives, under one lock for the whole queue. Loads, asks shared/queueRules.ts, saves and,
 * once committed, sends the notices.
 */
import { QUEUE_STALE_MS } from '../../shared/gameRules.js';
import type { QueueResponse } from '../../shared/protocol.js';
import { statusAt } from '../../shared/inviteRules.js';
import { isWaiting, pickOpponent } from '../../shared/queueRules.js';
import type { QueueEntry } from '../../shared/queueRules.js';
import { activityOf, canJoinQueue } from '../../shared/userActivity.js';
import { pendingSent } from '../db/invitesRepo.js';
import { findActiveMatchId } from '../db/matchesRepo.js';
import {
  allEntries,
  lastRandomOpponent,
  lockQueue,
  removeEntries,
  removeSeenUntil,
  saveEntry,
} from '../db/queueRepo.js';
import type { Db } from '../db/types.js';
import type { CreatedMatch, MatchService } from './matchService.js';

/** I am waiting for a friend's answer: I cannot also wait in the line. */
export type QueueError = { error: 'invite_pending' };

interface Outcome {
  response: QueueResponse | QueueError;
  /** The match this request created, still to be announced. */
  created?: CreatedMatch;
}

const NOT_QUEUED: QueueResponse = { waiting: null };

export function createQueueService(deps: { db: Db; matches: MatchService; now: () => number }) {
  const { db, matches, now } = deps;

  /** `joining`: take a place if I have none. A heartbeat never does, or it could undo a leave. */
  async function wait(userId: string, joining: boolean): Promise<QueueResponse | QueueError> {
    // Applies the deadlines of my match, which may close it and put me back in the line.
    await matches.activeMatchId(userId);

    const outcome = await db.transaction(async (tx): Promise<Outcome> => {
      await lockQueue(tx);
      const t = now();
      const entries = await allEntries(tx);
      let mine = entries.find((entry) => entry.userId === userId);
      // Coming back after being away too long is a new place in the line.
      if (joining && mine && !isWaiting(mine, t)) mine = undefined;

      // Another request may have paired me while this one waited for the lock.
      const matchId = await findActiveMatchId(tx, userId);
      const sent = await pendingSent(tx, userId);
      const activity = activityOf({
        inMatch: matchId !== null,
        inQueue: mine !== undefined,
        hasSentInvite: sent !== null && statusAt(sent, t) === 'pending',
      });
      if (activity === 'match') return { response: { matched: { id: matchId! } } };
      if (!joining && !mine) return { response: NOT_QUEUED };
      if (!canJoinQueue(activity)) return { response: { error: 'invite_pending' } };

      const me: QueueEntry = mine
        ? { ...mine, lastSeenAt: t }
        : {
            userId,
            joinedAt: t,
            lastSeenAt: t,
            lastOpponentId: await lastRandomOpponent(tx, userId),
          };
      await removeSeenUntil(tx, t - QUEUE_STALE_MS);

      let others = entries.filter((entry) => entry.userId !== userId);
      for (;;) {
        const rival = pickOpponent(me, others, t);
        if (!rival) break;
        // The one who has waited is player 1.
        const created = await matches.insert(tx, [rival.userId, userId], 'random', [
          rival.joinedAt,
          me.joinedAt,
        ]);
        if (created) return { response: { matched: { id: created.row.id } }, created };
        // The rival got a match some other way: they are no longer waiting.
        await removeEntries(tx, [rival.userId]);
        others = others.filter((entry) => entry !== rival);
      }

      await saveEntry(tx, me);
      return { response: { waiting: { since: me.joinedAt } } };
    });

    if (outcome.created) await matches.announce(outcome.created);
    return outcome.response;
  }

  /** Answers my match if I was paired before I could leave. */
  async function leave(userId: string): Promise<QueueResponse> {
    // Before removing: closing an expired match could put me back in the line.
    await matches.activeMatchId(userId);
    return db.transaction(async (tx): Promise<QueueResponse> => {
      await lockQueue(tx);
      await removeEntries(tx, [userId]);
      const matchId = await findActiveMatchId(tx, userId);
      return matchId ? { matched: { id: matchId } } : NOT_QUEUED;
    });
  }

  return {
    join: (userId: string) => wait(userId, true),
    heartbeat: (userId: string) => wait(userId, false),
    leave,
  };
}

export type QueueService = ReturnType<typeof createQueueService>;
