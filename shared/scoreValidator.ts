/** Accepts or clips each count that reaches the API (Plan 08 §5). Pure. */
import { COUNT_RATE_MARGIN, MATCH_DURATION_MS, MAX_COUNT_RATE } from './gameRules.js';

export interface ScoreCheck {
  /** Last accepted count. */
  accepted: number;
  reported: number;
  /** Time since the last report (or since the start). */
  sinceReportMs: number;
  sinceStartMs: number;
}

export interface ScoreVerdict {
  count: number;
  /** True when the report was faster than anybody can move. */
  clipped: boolean;
}

const atRate = (ms: number) => Math.floor((MAX_COUNT_RATE * Math.max(0, ms)) / 1000);

export function validateScore(check: ScoreCheck): ScoreVerdict {
  const { accepted, reported, sinceReportMs, sinceStartMs } = check;
  const step = accepted + atRate(sinceReportMs) + COUNT_RATE_MARGIN;
  // Many requests in a row cannot add the margin again and again past this ceiling.
  const total = atRate(Math.min(sinceStartMs, MATCH_DURATION_MS)) + COUNT_RATE_MARGIN;
  const limit = Math.max(accepted, Math.min(step, total));
  // The count never goes down.
  return { count: Math.max(accepted, Math.min(reported, limit)), clipped: reported > limit };
}
