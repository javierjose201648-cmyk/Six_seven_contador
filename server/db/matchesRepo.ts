import { and, eq, notInArray, or } from 'drizzle-orm';
import type { MatchState, PlayerSlot } from '../../shared/matchMachine.js';
import { matches } from './schema.js';
import type { MatchRow } from './schema.js';
import type { Db } from './types.js';

const ms = (date: Date | null) => (date === null ? null : date.getTime());
const date = (value: number | null) => (value === null ? null : new Date(value));

export async function findMatch(db: Db, id: string): Promise<MatchRow | null> {
  const rows = await db.select().from(matches).where(eq(matches.id, id)).limit(1);
  return rows[0] ?? null;
}

/** Locks the row until the transaction ends, so two requests never step on each other. */
export async function lockMatch(tx: Db, id: string): Promise<MatchRow | null> {
  const rows = await tx.select().from(matches).where(eq(matches.id, id)).for('update');
  return rows[0] ?? null;
}

export async function findActiveMatchId(db: Db, userId: string): Promise<string | null> {
  const rows = await db
    .select({ id: matches.id })
    .from(matches)
    .where(
      and(
        or(eq(matches.player1Id, userId), eq(matches.player2Id, userId)),
        notInArray(matches.status, ['finished', 'cancelled']),
      ),
    )
    .limit(1);
  return rows[0]?.id ?? null;
}

export function toState(row: MatchRow): MatchState {
  const first: PlayerSlot = {
    ready: row.player1Ready,
    score: row.player1Score,
    seq: row.player1Seq,
    seenAt: ms(row.player1SeenAt),
    final: row.player1Final,
    leftAt: ms(row.player1LeftAt),
  };
  const second: PlayerSlot = {
    ready: row.player2Ready,
    score: row.player2Score,
    seq: row.player2Seq,
    seenAt: ms(row.player2SeenAt),
    final: row.player2Final,
    leftAt: ms(row.player2LeftAt),
  };
  return {
    status: row.status,
    players: [first, second],
    readyDeadline: row.readyDeadline.getTime(),
    startsAt: ms(row.startsAt),
    endsAt: ms(row.endsAt),
    result: row.result,
    endReason: row.endReason,
    flagged: row.flagged,
    finishedAt: ms(row.finishedAt),
  };
}

/** The columns that a match state is stored in. */
export function toColumns(state: MatchState) {
  const [first, second] = state.players;
  return {
    status: state.status,
    player1Ready: first.ready,
    player2Ready: second.ready,
    player1Score: first.score,
    player2Score: second.score,
    player1Seq: first.seq,
    player2Seq: second.seq,
    player1SeenAt: date(first.seenAt),
    player2SeenAt: date(second.seenAt),
    player1Final: first.final,
    player2Final: second.final,
    player1LeftAt: date(first.leftAt),
    player2LeftAt: date(second.leftAt),
    readyDeadline: new Date(state.readyDeadline),
    startsAt: date(state.startsAt),
    endsAt: date(state.endsAt),
    result: state.result,
    endReason: state.endReason,
    flagged: state.flagged,
    finishedAt: date(state.finishedAt),
  };
}
