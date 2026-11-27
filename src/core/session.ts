import { ABSENT_RESET_MS } from '../config';
import { INITIAL_CYCLE_STATE } from './cycleCounter';
import type { CycleStep } from './cycleCounter';
import { INITIAL_PLAYER_STATE, stepPlayer } from './player';
import type { PlayerState } from './player';
import type { Person } from './types';

/** The single player plus the counter reset rules (SPEC §5). */
export interface SessionState {
  player: PlayerState;
  /** Since when nobody is in front of the camera; null while someone is. */
  absentSince: number | null;
}

export const INITIAL_SESSION: SessionState = {
  player: INITIAL_PLAYER_STATE,
  absentSince: null,
};

export interface SessionStep {
  state: SessionState;
  cycleStep: CycleStep | null;
  /** True on the frame where the counter went back to 0 because nobody was there. */
  autoReset: boolean;
}

export interface SessionOptions {
  /** False during a match: leaving the frame keeps the count (D19 applies only to Práctica). */
  autoReset?: boolean;
}

/** One frame. `person` is whoever is in front of the camera, or null. */
export function stepSession(
  state: SessionState,
  person: Person | null,
  t: number,
  { autoReset = true }: SessionOptions = {},
): SessionStep {
  const { state: player, cycleStep } = stepPlayer(state.player, person, t);
  if (person) return { state: { player, absentSince: null }, cycleStep, autoReset: false };

  const absentSince = state.absentSince ?? t;
  const counting = player.cycle !== INITIAL_CYCLE_STATE;
  if (autoReset && counting && t - absentSince >= ABSENT_RESET_MS) {
    return {
      state: { player: { ...player, cycle: INITIAL_CYCLE_STATE }, absentSince },
      cycleStep,
      autoReset: true,
    };
  }
  return { state: { player, absentSince }, cycleStep, autoReset: false };
}

/** Manual reset (key): the counter and the partial cycle go to 0; eligibility is kept. */
export function resetCount(state: SessionState): SessionState {
  return { ...state, player: { ...state.player, cycle: INITIAL_CYCLE_STATE } };
}

/** Milliseconds left before the automatic reset, or null when it is not pending. */
export function autoResetInMs(state: SessionState, t: number): number | null {
  if (state.absentSince === null || state.player.cycle === INITIAL_CYCLE_STATE) return null;
  return Math.max(0, ABSENT_RESET_MS - (t - state.absentSince));
}
