/**
 * The life of a match (Plan 04). Pure: state, event and time in; state and effects out. There are no
 * timers: every call first applies whatever deadlines have passed.
 */
import {
  ABANDON_AFTER_MS,
  COUNTDOWN_LEAD_MS,
  COUNTDOWN_MS,
  FINAL_EARLY_TOLERANCE_MS,
  FINAL_SCORE_GRACE_MS,
  MATCH_DURATION_MS,
  READY_TIMEOUT_MS,
} from './gameRules.js';
import { decideResult } from './matchResult.js';
import type { MatchResult, PlayerIndex } from './matchResult.js';
import { validateScore } from './scoreValidator.js';

export type MatchMode = 'friend' | 'random';
export type MatchStatus =
  | 'waiting_ready'
  | 'countdown'
  | 'playing'
  | 'collecting'
  | 'finished'
  | 'cancelled';
export type CancelReason = 'ready_timeout' | 'cancelled_before_start' | 'both_left';
export type EndReason = 'time' | 'opponent_left' | CancelReason;

export interface PlayerSlot {
  ready: boolean;
  /** Last accepted count. */
  score: number;
  seq: number;
  /** Last accepted report; null before the match starts. */
  seenAt: number | null;
  final: boolean;
  leftAt: number | null;
}

export interface MatchState {
  status: MatchStatus;
  players: [PlayerSlot, PlayerSlot];
  readyDeadline: number;
  startsAt: number | null;
  endsAt: number | null;
  result: MatchResult | null;
  endReason: EndReason | null;
  /** Some count was clipped. */
  flagged: boolean;
  finishedAt: number | null;
}

export type PlayerEvent =
  | { type: 'ready' }
  | { type: 'score'; count: number; seq: number }
  | { type: 'final'; count: number }
  | { type: 'leave' };

export type MatchEvent = { type: 'tick' } | (PlayerEvent & { player: PlayerIndex });

export type MatchEffect =
  | { type: 'countdown' }
  /** `to` is told that the other player left. */
  | { type: 'opponentLeft'; to: PlayerIndex }
  | { type: 'ended' }
  | { type: 'cancelled' };

export interface MatchStep {
  state: MatchState;
  effects: MatchEffect[];
}

const newSlot = (): PlayerSlot => ({
  ready: false,
  score: 0,
  seq: 0,
  seenAt: null,
  final: false,
  leftAt: null,
});

export function newMatch(now: number): MatchState {
  return {
    status: 'waiting_ready',
    players: [newSlot(), newSlot()],
    readyDeadline: now + READY_TIMEOUT_MS,
    startsAt: null,
    endsAt: null,
    result: null,
    endReason: null,
    flagged: false,
    finishedAt: null,
  };
}

export const isOver = (status: MatchStatus): boolean =>
  status === 'finished' || status === 'cancelled';

const otherThan = (player: PlayerIndex): PlayerIndex => (player === 0 ? 1 : 0);

export function stepMatch(previous: MatchState, event: MatchEvent, now: number): MatchStep {
  const state: MatchState = {
    ...previous,
    players: [{ ...previous.players[0] }, { ...previous.players[1] }],
  };
  const effects: MatchEffect[] = [];
  advance(state, now, effects);
  if (event.type !== 'tick') {
    apply(state, event, now, effects);
    // The event may have completed something, such as the second final count.
    advance(state, now, effects);
  }
  return { state, effects };
}

function cancel(state: MatchState, reason: CancelReason, now: number, effects: MatchEffect[]): void {
  state.status = 'cancelled';
  state.endReason = reason;
  state.finishedAt = now;
  effects.push({ type: 'cancelled' });
}

/** Applies every deadline that has passed. */
function advance(state: MatchState, now: number, effects: MatchEffect[]): void {
  if (state.status === 'waiting_ready' && now >= state.readyDeadline) {
    cancel(state, 'ready_timeout', now, effects);
  }
  if (state.status === 'countdown' && now >= state.startsAt!) {
    state.status = 'playing';
    // The silence that counts as leaving is measured from the start.
    for (const slot of state.players) slot.seenAt = state.startsAt;
  }
  if (state.status === 'playing') {
    freezeSilentPlayers(state, now, effects);
  }
  if (state.status === 'playing' && now >= state.endsAt!) {
    state.status = 'collecting';
  }
  if (state.status === 'collecting') {
    const allIn = state.players.every((slot) => slot.final || slot.leftAt !== null);
    if (allIn || now >= state.endsAt! + FINAL_SCORE_GRACE_MS) finish(state, now, effects);
  }
}

/** Ten seconds without a report, completed before the end of the match (D23). */
function freezeSilentPlayers(state: MatchState, now: number, effects: MatchEffect[]): void {
  const gone: PlayerIndex[] = [];
  for (const index of [0, 1] as const) {
    const slot = state.players[index];
    const deadline = slot.seenAt! + ABANDON_AFTER_MS;
    if (slot.leftAt !== null || deadline > now || deadline >= state.endsAt!) continue;
    slot.leftAt = deadline;
    gone.push(index);
  }
  afterLeaving(state, gone, now, effects);
}

function afterLeaving(
  state: MatchState,
  gone: readonly PlayerIndex[],
  now: number,
  effects: MatchEffect[],
): void {
  if (gone.length === 0) return;
  if (state.players.every((slot) => slot.leftAt !== null)) {
    cancel(state, 'both_left', now, effects);
    return;
  }
  for (const index of gone) effects.push({ type: 'opponentLeft', to: otherThan(index) });
}

function finish(state: MatchState, now: number, effects: MatchEffect[]): void {
  const [first, second] = state.players;
  const standing = (slot: PlayerSlot) => ({ score: slot.score, left: slot.leftAt !== null });
  state.status = 'finished';
  state.result = decideResult(standing(first), standing(second));
  state.endReason = state.players.some((slot) => slot.leftAt !== null) ? 'opponent_left' : 'time';
  state.finishedAt = now;
  effects.push({ type: 'ended' });
}

function apply(
  state: MatchState,
  event: PlayerEvent & { player: PlayerIndex },
  now: number,
  effects: MatchEffect[],
): void {
  const slot = state.players[event.player];
  const counting = state.status === 'playing' || state.status === 'collecting';
  switch (event.type) {
    case 'ready': {
      if (state.status !== 'waiting_ready') return;
      slot.ready = true;
      if (!state.players.every((player) => player.ready)) return;
      state.status = 'countdown';
      state.startsAt = now + COUNTDOWN_LEAD_MS + COUNTDOWN_MS;
      state.endsAt = state.startsAt + MATCH_DURATION_MS;
      effects.push({ type: 'countdown' });
      return;
    }
    case 'score': {
      if (!counting || slot.leftAt !== null || slot.final || event.seq <= slot.seq) return;
      slot.seq = event.seq;
      accept(state, slot, event.count, now);
      return;
    }
    case 'final': {
      if (!counting || slot.leftAt !== null || slot.final) return;
      slot.final = now >= state.endsAt! - FINAL_EARLY_TOLERANCE_MS;
      accept(state, slot, event.count, now);
      return;
    }
    case 'leave': {
      if (state.status === 'waiting_ready' || state.status === 'countdown') {
        cancel(state, 'cancelled_before_start', now, effects);
        return;
      }
      // After the 60 s there is nothing left to abandon.
      if (state.status !== 'playing' || slot.leftAt !== null) return;
      slot.leftAt = now;
      afterLeaving(state, [event.player], now, effects);
    }
  }
}

function accept(state: MatchState, slot: PlayerSlot, reported: number, now: number): void {
  const verdict = validateScore({
    accepted: slot.score,
    reported,
    sinceReportMs: now - slot.seenAt!,
    sinceStartMs: now - state.startsAt!,
  });
  slot.score = verdict.count;
  slot.seenAt = now;
  state.flagged ||= verdict.clipped;
}
