/** Decides when to send the live, official and final counts (Plan 06). Pure. */
import {
  FINAL_SEND_DELAY_MS,
  LIVE_SCORE_INTERVAL_MS,
  SCORE_REPORT_INTERVAL_MS,
} from '../config';
import type { MatchWindow } from './match';

export interface ReporterState {
  liveCount: number | null;
  liveAt: number | null;
  officialAt: number | null;
  finalAt: number | null;
  /** Last sequence number used for an official report. */
  seq: number;
}

export function newReporter(seq = 0): ReporterState {
  return { liveCount: null, liveAt: null, officialAt: null, finalAt: null, seq };
}

export interface ReporterStep {
  state: ReporterState;
  /** For the live channel, only when it changed. */
  live?: number;
  /** For the API, once per second even without changes: it also means "still here". */
  official?: { count: number; seq: number };
  /** For the API after the end, repeated until the server has it. */
  final?: number;
}

const due = (last: number | null, t: number, interval: number) =>
  last === null || t - last >= interval;

export function stepReporter(
  state: ReporterState,
  input: { count: number; t: number; window: MatchWindow; finalReceived: boolean },
): ReporterStep {
  const { count, t, window, finalReceived } = input;
  if (t < window.startsAt) return { state };
  const next = { ...state };
  const step: ReporterStep = { state: next };
  const over = t >= window.endsAt;

  const liveDue = over || due(state.liveAt, t, LIVE_SCORE_INTERVAL_MS);
  if (count !== state.liveCount && liveDue) {
    next.liveCount = count;
    next.liveAt = t;
    step.live = count;
  }

  if (!over) {
    if (due(state.officialAt, t, SCORE_REPORT_INTERVAL_MS)) {
      next.officialAt = t;
      next.seq = state.seq + 1;
      step.official = { count, seq: next.seq };
    }
  } else if (
    !finalReceived &&
    // A frame captured just before the end may still be on its way.
    t >= window.endsAt + FINAL_SEND_DELAY_MS &&
    due(state.finalAt, t, SCORE_REPORT_INTERVAL_MS)
  ) {
    next.finalAt = t;
    step.final = count;
  }
  return step;
}
