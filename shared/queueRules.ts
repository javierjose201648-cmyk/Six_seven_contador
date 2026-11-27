/** The line of random battle (Plan 05 B). Pure: who is waiting and what time it is come in. */
import { QUEUE_STALE_MS } from './gameRules.js';
import type { EndReason, MatchMode } from './matchMachine.js';

export interface QueueEntry {
  userId: string;
  joinedAt: number;
  /** Last heartbeat. */
  lastSeenAt: number;
  /** Rival of their previous random match, if any. */
  lastOpponentId: string | null;
}

/** Without a heartbeat for too long, they closed the tab without saying so. */
export const isWaiting = (entry: QueueEntry, now: number): boolean =>
  now - entry.lastSeenAt < QUEUE_STALE_MS;

const repeats = (a: QueueEntry, b: QueueEntry): boolean =>
  a.lastOpponentId === b.userId || b.lastOpponentId === a.userId;

/**
 * Who `me` should play: whoever has waited longest, skipping the rival just played if somebody else
 * is waiting. Null if nobody is.
 */
export function pickOpponent(
  me: QueueEntry,
  entries: readonly QueueEntry[],
  now: number,
): QueueEntry | null {
  const waiting = entries
    .filter((entry) => entry.userId !== me.userId && isWaiting(entry, now))
    .sort((a, b) => a.joinedAt - b.joinedAt || a.userId.localeCompare(b.userId));
  return waiting.find((entry) => !repeats(me, entry)) ?? waiting[0] ?? null;
}

/**
 * A random match cancelled because somebody never said ready sends whoever did back to the line,
 * with their original place.
 */
export const returnsToQueue = (
  mode: MatchMode,
  endReason: EndReason | null,
  ready: boolean,
): boolean => mode === 'random' && endReason === 'ready_timeout' && ready;
