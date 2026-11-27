import { describe, expect, it } from 'vitest';
import { COUNT_RATE_MARGIN, SCORE_REPORT_INTERVAL_MS } from '../../shared/gameRules';
import { validateScore } from '../../shared/scoreValidator';
import { INITIAL_PLAYER_STATE, stepPlayer } from '../../src/core/player';
import { primaryPerson } from '../../src/core/primaryPerson';
import { loadFixtures } from '../core/replay';

describe('validateScore', () => {
  it('accepts a believable rise', () => {
    const check = { accepted: 10, reported: 13, sinceReportMs: 1000, sinceStartMs: 20_000 };
    expect(validateScore(check)).toEqual({ count: 13, clipped: false });
  });

  it('clips 500 reported at 5 s', () => {
    const check = { accepted: 0, reported: 500, sinceReportMs: 5000, sinceStartMs: 5000 };
    expect(validateScore(check)).toEqual({ count: 22 + COUNT_RATE_MARGIN, clipped: true });
  });

  it('never lowers the count', () => {
    const check = { accepted: 10, reported: 2, sinceReportMs: 1000, sinceStartMs: 20_000 };
    expect(validateScore(check)).toEqual({ count: 10, clipped: false });
  });

  it('does not let repeated requests pile up the margin', () => {
    let accepted = 0;
    for (let i = 0; i < 100; i++) {
      const check = { accepted, reported: 999, sinceReportMs: 0, sinceStartMs: 2000 };
      accepted = validateScore(check).count;
    }
    expect(accepted).toBe(9 + COUNT_RATE_MARGIN);
  });

  it('stops growing after the 60 s', () => {
    const late = { accepted: 0, reported: 999, sinceReportMs: 90_000, sinceStartMs: 90_000 };
    expect(validateScore(late).count).toBe(270 + COUNT_RATE_MARGIN);
  });

  it('never clips a real recording reported once per second', () => {
    for (const { file, recording } of loadFixtures()) {
      const start = recording.frames[0]!.t;
      let player = INITIAL_PLAYER_STATE;
      let accepted = 0;
      let reportedAt = start;
      for (const frame of recording.frames) {
        player = stepPlayer(player, primaryPerson(frame.persons), frame.t).state;
        if (frame.t - reportedAt < SCORE_REPORT_INTERVAL_MS) continue;
        const verdict = validateScore({
          accepted,
          reported: player.cycle.count,
          sinceReportMs: frame.t - reportedAt,
          sinceStartMs: frame.t - start,
        });
        expect(verdict.clipped, file).toBe(false);
        accepted = verdict.count;
        reportedAt = frame.t;
      }
    }
  });
});
