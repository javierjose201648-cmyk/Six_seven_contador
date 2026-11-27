/**
 * What a match means for the camera loop (Plan 06): which part of it we are in and whether a frame
 * counts. Pure; the window is already in the timeline of the camera frames.
 */
import { COUNTDOWN_MS, GO_MS } from '../config';
import { INITIAL_SESSION, resetCount, stepSession } from './session';
import type { SessionState, SessionStep } from './session';
import type { Person } from './types';

export interface MatchWindow {
  startsAt: number;
  endsAt: number;
}

export type MatchPhase =
  | { kind: 'waitingReady' }
  /** Both are ready; the 3 has not appeared yet. */
  | { kind: 'getReady' }
  | { kind: 'countdown'; secondsLeft: number }
  /** "¡YA!": already playing. */
  | { kind: 'go'; msLeft: number }
  | { kind: 'playing'; msLeft: number }
  /** Time is up; waiting for the result. */
  | { kind: 'collecting' };

export function matchPhase(window: MatchWindow | null, t: number): MatchPhase {
  if (!window) return { kind: 'waitingReady' };
  const toStart = window.startsAt - t;
  if (toStart > COUNTDOWN_MS) return { kind: 'getReady' };
  if (toStart > 0) return { kind: 'countdown', secondsLeft: Math.ceil(toStart / 1000) };
  const msLeft = window.endsAt - t;
  if (msLeft <= 0) return { kind: 'collecting' };
  return { kind: -toStart < GO_MS ? 'go' : 'playing', msLeft };
}

/** startsAt ≤ t < endsAt */
export function shouldCount(window: MatchWindow, t: number): boolean {
  return t >= window.startsAt && t < window.endsAt;
}

export interface MatchCounter {
  session: SessionState;
  /** True once the count was put to 0 for the start. */
  started: boolean;
  /** What the server already had when this page joined a match in progress. */
  base: number;
  /** The player's count in this match; frozen from endsAt on. */
  count: number;
}

export function newMatchCounter(base = 0): MatchCounter {
  return { session: INITIAL_SESSION, started: false, base, count: base };
}

/**
 * One camera frame. Before the start the session runs (for the skeleton and the guide) but nothing
 * is kept; eligibility carries over, so who is already in place counts from the first move.
 */
export function stepMatchFrame(
  counter: MatchCounter,
  person: Person | null,
  t: number,
  window: MatchWindow | null,
): { counter: MatchCounter; step: SessionStep } {
  const starting = window !== null && !counter.started && t >= window.startsAt;
  const session = starting ? resetCount(counter.session) : counter.session;
  const step = stepSession(session, person, t, { autoReset: false });
  const counts = window !== null && shouldCount(window, t);
  return {
    counter: {
      session: step.state,
      started: counter.started || starting,
      base: counter.base,
      count: counts ? counter.base + step.state.player.cycle.count : counter.count,
    },
    step,
  };
}
