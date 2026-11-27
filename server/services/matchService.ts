/**
 * Loads a match with its row locked, runs the pure step of shared/matchMachine.ts, saves (match and
 * records in one transaction) and, once committed, sends the notices.
 */
import { eq, inArray, sql } from 'drizzle-orm';
import type { Invite } from '../../shared/inviteRules.js';
import { isOver, newMatch, stepMatch } from '../../shared/matchMachine.js';
import type { MatchEffect, MatchMode, MatchState, PlayerEvent } from '../../shared/matchMachine.js';
import { outcomeFor, recordChange } from '../../shared/matchResult.js';
import type { PlayerIndex } from '../../shared/matchResult.js';
import { DELETED_PLAYER_NAME } from '../../shared/protocol.js';
import type { MatchDto, UserNotice } from '../../shared/protocol.js';
import { returnsToQueue } from '../../shared/queueRules.js';
import { cancelInvitesOf, describeInvites } from '../db/invitesRepo.js';
import { findActiveMatchId, findMatch, lockMatch, toColumns, toState } from '../db/matchesRepo.js';
import { removeEntries, saveEntry } from '../db/queueRepo.js';
import { matches, profiles } from '../db/schema.js';
import type { MatchRow, Profile } from '../db/schema.js';
import type { Db } from '../db/types.js';
import type { Notifier } from '../realtime/notify.js';

export interface MatchServiceDeps {
  db: Db;
  notifier: Notifier;
  now: () => number;
}

interface Applied {
  row: MatchRow;
  state: MatchState;
  effects: MatchEffect[];
}

/** A seat is null once that account is deleted. */
const playerIds = (row: MatchRow): [string | null, string | null] => [
  row.player1Id,
  row.player2Id,
];

type Players = [Profile | null, Profile | null];

function indexOf(row: MatchRow, userId: string): PlayerIndex | null {
  if (row.player1Id === userId) return 0;
  return row.player2Id === userId ? 1 : null;
}

/** A match just created, with the invitations it made pointless. */
export interface CreatedMatch {
  row: MatchRow;
  cancelled: Invite[];
}

export function createMatchService({ db, notifier, now }: MatchServiceDeps) {
  async function addToRecords(tx: Db, row: MatchRow, state: MatchState): Promise<void> {
    const ids = playerIds(row);
    // Always in the same order, so that two matches closing at once cannot deadlock.
    const order = (ids[0] ?? '') < (ids[1] ?? '') ? ([0, 1] as const) : ([1, 0] as const);
    for (const index of order) {
      const id = ids[index];
      if (id === null) continue;
      const change = recordChange(outcomeFor(state.result!, index));
      await tx
        .update(profiles)
        .set({
          wins: sql`${profiles.wins} + ${change.wins}`,
          losses: sql`${profiles.losses} + ${change.losses}`,
          draws: sql`${profiles.draws} + ${change.draws}`,
        })
        .where(eq(profiles.id, id));
    }
  }

  /**
   * Back to the line for whoever was ready in a random match that the other never joined. Counted as
   * seen no later than the deadline, so a match closed long after does not bring a ghost back.
   */
  async function requeue(tx: Db, row: MatchRow, state: MatchState): Promise<void> {
    const ids = playerIds(row);
    const queuedAt = [row.player1QueuedAt, row.player2QueuedAt];
    for (const index of [0, 1] as const) {
      const joined = queuedAt[index];
      const userId = ids[index];
      const ready = state.players[index].ready;
      if (!userId || !joined || !returnsToQueue(row.mode, state.endReason, ready)) continue;
      await saveEntry(tx, {
        userId,
        joinedAt: joined.getTime(),
        lastSeenAt: Math.min(now(), state.readyDeadline),
        lastOpponentId: ids[index === 0 ? 1 : 0],
      });
    }
  }

  /** `event` null only applies the deadlines. Null if the match is not this user's. */
  async function applyEvent(
    matchId: string,
    userId: string,
    event: PlayerEvent | null,
  ): Promise<Applied | null> {
    return db.transaction(async (tx): Promise<Applied | null> => {
      const row = await lockMatch(tx, matchId);
      if (!row) return null;
      const player = indexOf(row, userId);
      if (player === null) return null;
      const before = toState(row);
      // A finished match never changes again.
      if (isOver(before.status)) return { row, state: before, effects: [] };
      const { state, effects } = stepMatch(
        before,
        event ? { ...event, player } : { type: 'tick' },
        now(),
      );
      await tx.update(matches).set(toColumns(state)).where(eq(matches.id, matchId));
      if (effects.some((effect) => effect.type === 'ended')) await addToRecords(tx, row, state);
      if (effects.some((effect) => effect.type === 'cancelled')) await requeue(tx, row, state);
      return { row, state, effects };
    });
  }

  async function profilesOf(row: MatchRow): Promise<Players> {
    const ids = playerIds(row).filter((id) => id !== null);
    const found = await db.select().from(profiles).where(inArray(profiles.id, ids));
    const [first, second] = playerIds(row).map((id) => found.find((p) => p.id === id) ?? null);
    return [first!, second!];
  }

  async function notify({ row, state, effects }: Applied, players: Players) {
    const matchId = row.id;
    const sends: Promise<void>[] = [];
    const send = (index: PlayerIndex, notice: UserNotice) => {
      const to = playerIds(row)[index];
      if (to !== null) sends.push(notifier.toUser(to, notice));
    };

    for (const effect of effects) {
      if (effect.type === 'opponentLeft') {
        const frozenScore = state.players[effect.to === 0 ? 1 : 0].score;
        send(effect.to, { type: 'match.opponentLeft', matchId, frozenScore });
        continue;
      }
      for (const index of [0, 1] as const) {
        const other = index === 0 ? 1 : 0;
        if (effect.type === 'countdown') {
          const { startsAt, endsAt } = state;
          send(index, { type: 'match.countdown', matchId, startsAt: startsAt!, endsAt: endsAt! });
        } else if (effect.type === 'ended') {
          const player = players[index];
          if (!player) continue;
          const { wins, losses, draws } = player;
          send(index, {
            type: 'match.ended',
            matchId,
            result: outcomeFor(state.result!, index),
            yourScore: state.players[index].score,
            opponentScore: state.players[other].score,
            reason: state.endReason === 'opponent_left' ? 'opponent_left' : 'time',
            stats: { wins, losses, draws },
          });
        } else {
          const reason = state.endReason;
          if (reason === 'time' || reason === 'opponent_left' || reason === null) continue;
          send(index, { type: 'match.cancelled', matchId, reason });
        }
      }
    }
    await Promise.all(sends);
  }

  function toDto({ row, state }: Applied, players: Players, me: PlayerIndex): MatchDto {
    const them = me === 0 ? 1 : 0;
    const mine = state.players[me];
    const theirs = state.players[them];
    // Whoever is asking has an account; the other one may have deleted theirs.
    const { wins, losses, draws } = players[me]!;
    const rival = players[them];
    return {
      id: row.id,
      mode: row.mode,
      status: state.status,
      you: {
        ready: mine.ready,
        score: mine.score,
        seq: mine.seq,
        final: mine.final,
        left: mine.leftAt !== null,
      },
      opponent: {
        id: rival?.id ?? null,
        username: rival?.username ?? DELETED_PLAYER_NAME,
        wins: rival?.wins ?? 0,
        ready: theirs.ready,
        score: theirs.score,
        leftAt: theirs.leftAt,
      },
      readyDeadline: state.readyDeadline,
      startsAt: state.startsAt,
      endsAt: state.endsAt,
      result: state.result === null ? null : outcomeFor(state.result, me),
      endReason: state.endReason,
      stats: { wins, losses, draws },
    };
  }

  /** One request about a match: apply, notify, and answer what the player now sees. */
  async function handle(
    matchId: string,
    userId: string,
    event: PlayerEvent | null,
  ): Promise<MatchDto | null> {
    const applied = await applyEvent(matchId, userId, event);
    if (!applied) return null;
    const players = await profilesOf(applied.row);
    await notify(applied, players);
    return toDto(applied, players, indexOf(applied.row, userId)!);
  }

  /** My unfinished match, after applying its deadlines (it may close right here). */
  async function activeMatchId(userId: string): Promise<string | null> {
    const id = await findActiveMatchId(db, userId);
    if (!id) return null;
    const match = await handle(id, userId, null);
    return match && !isOver(match.status) ? id : null;
  }

  /**
   * Creates a match inside the caller's transaction, takes both out of the queue and cancels their
   * pending invitations. Null when one of the two is already in a match. Call `announce` once the
   * transaction has committed.
   */
  async function insert(
    tx: Db,
    ids: [string, string],
    mode: MatchMode,
    queuedAt: [number, number] | null,
  ): Promise<CreatedMatch | null> {
    // Locking both profiles makes two simultaneous creations wait for each other.
    await tx
      .select({ id: profiles.id })
      .from(profiles)
      .where(inArray(profiles.id, ids))
      .orderBy(profiles.id)
      .for('update');
    for (const id of ids) {
      if (await findActiveMatchId(tx, id)) return null;
    }
    const created = now();
    const rows = await tx
      .insert(matches)
      .values({
        mode,
        player1Id: ids[0],
        player2Id: ids[1],
        player1QueuedAt: queuedAt ? new Date(queuedAt[0]) : null,
        player2QueuedAt: queuedAt ? new Date(queuedAt[1]) : null,
        createdAt: new Date(created),
        ...toColumns(newMatch(created)),
      })
      .returning();
    await removeEntries(tx, ids);
    return { row: rows[0]!, cancelled: await cancelInvitesOf(tx, ids) };
  }

  /** Tells both players that they have a match, and whoever had an invitation now cancelled. */
  async function announce({ row, cancelled }: CreatedMatch): Promise<void> {
    for (const invite of await describeInvites(db, cancelled)) {
      const notice = { type: 'battle.inviteCancelled', invite } as const;
      await Promise.all([invite.from.id, invite.to.id].map((id) => notifier.toUser(id, notice)));
    }
    const players = await profilesOf(row);
    await Promise.all(
      ([0, 1] as const).map((index) => {
        const opponent = players[index === 0 ? 1 : 0]!;
        return notifier.toUser(playerIds(row)[index]!, {
          type: 'match.found',
          matchId: row.id,
          mode: row.mode,
          opponent: { username: opponent.username, wins: opponent.wins },
          readyDeadline: row.readyDeadline.getTime(),
        });
      }),
    );
  }

  /** The current state, applying whatever deadlines passed. */
  async function get(matchId: string, userId: string): Promise<MatchDto | null> {
    // Somebody else's match is not even locked.
    const row = await findMatch(db, matchId);
    if (!row || indexOf(row, userId) === null) return null;
    return handle(matchId, userId, null);
  }

  return { get, handle, activeMatchId, insert, announce };
}

export type MatchService = ReturnType<typeof createMatchService>;
