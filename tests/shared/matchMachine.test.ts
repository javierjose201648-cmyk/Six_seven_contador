import { describe, expect, it } from 'vitest';
import {
  ABANDON_AFTER_MS,
  COUNTDOWN_LEAD_MS,
  COUNTDOWN_MS,
  FINAL_SCORE_GRACE_MS,
  MATCH_DURATION_MS,
  READY_TIMEOUT_MS,
} from '../../shared/gameRules';
import { newMatch, stepMatch } from '../../shared/matchMachine';
import type { MatchEffect, MatchEvent, MatchState } from '../../shared/matchMachine';

const START = COUNTDOWN_LEAD_MS + COUNTDOWN_MS;
const END = START + MATCH_DURATION_MS;

/** A match plus every effect it produced. */
function match() {
  let state: MatchState = newMatch(0);
  const effects: MatchEffect[] = [];
  const send = (event: MatchEvent, now: number) => {
    const step = stepMatch(state, event, now);
    state = step.state;
    effects.push(...step.effects);
    return state;
  };
  return { send, effects, get: () => state };
}

function started() {
  const m = match();
  m.send({ type: 'ready', player: 0 }, 0);
  m.send({ type: 'ready', player: 1 }, 0);
  return m;
}

/** Reports once per second of play, rising 3 per second up to each target. null: silent. */
function report(
  m: ReturnType<typeof match>,
  targets: [number | null, number | null],
  from: number,
  to: number,
) {
  for (let s = from; s <= to; s++) {
    for (const player of [0, 1] as const) {
      const target = targets[player];
      if (target === null) continue;
      const count = Math.min(target, s * 3);
      m.send({ type: 'score', player, count, seq: s + 1 }, START + s * 1000);
    }
  }
}

describe('before the start', () => {
  it('starts the countdown only when both are ready, once', () => {
    const m = match();
    m.send({ type: 'ready', player: 0 }, 100);
    m.send({ type: 'ready', player: 0 }, 200);
    expect(m.get().status).toBe('waiting_ready');
    m.send({ type: 'ready', player: 1 }, 1000);
    m.send({ type: 'ready', player: 1 }, 1100);
    expect(m.get()).toMatchObject({
      status: 'countdown',
      startsAt: 1000 + START,
      endsAt: 1000 + END,
    });
    expect(m.effects).toEqual([{ type: 'countdown' }]);
  });

  it('is cancelled when the ready deadline passes', () => {
    const m = match();
    m.send({ type: 'ready', player: 0 }, 100);
    m.send({ type: 'ready', player: 1 }, READY_TIMEOUT_MS);
    expect(m.get()).toMatchObject({ status: 'cancelled', endReason: 'ready_timeout', result: null });
    expect(m.effects).toEqual([{ type: 'cancelled' }]);
  });

  it('is cancelled when someone leaves while waiting or during the countdown', () => {
    for (const m of [match(), started()]) {
      m.send({ type: 'leave', player: 1 }, 2000);
      expect(m.get()).toMatchObject({ status: 'cancelled', endReason: 'cancelled_before_start' });
    }
  });

  it('ignores counts sent before the start', () => {
    const m = started();
    m.send({ type: 'score', player: 0, count: 4, seq: 1 }, START - 1);
    m.send({ type: 'final', player: 0, count: 4 }, START - 1);
    expect(m.get().players[0]).toMatchObject({ score: 0, final: false });
  });
});

describe('playing', () => {
  it('moves through the deadlines by itself', () => {
    const m = started();
    expect(m.send({ type: 'tick' }, START - 1).status).toBe('countdown');
    expect(m.send({ type: 'tick' }, START).status).toBe('playing');
    report(m, [10, 10], 1, 59);
    expect(m.send({ type: 'tick' }, END - 1).status).toBe('playing');
    expect(m.send({ type: 'tick' }, END).status).toBe('collecting');
    expect(m.send({ type: 'tick' }, END + FINAL_SCORE_GRACE_MS - 1).status).toBe('collecting');
    expect(m.send({ type: 'tick' }, END + FINAL_SCORE_GRACE_MS).status).toBe('finished');
  });

  it('finishes as soon as both final counts arrive: 15 against 15 is a draw', () => {
    const m = started();
    report(m, [15, 15], 1, 59);
    m.send({ type: 'final', player: 0, count: 15 }, END + 50);
    expect(m.get().status).toBe('collecting');
    m.send({ type: 'final', player: 1, count: 15 }, END + 80);
    expect(m.get()).toMatchObject({ status: 'finished', result: 'draw', endReason: 'time' });
    expect(m.effects.filter((e) => e.type === 'ended')).toHaveLength(1);
  });

  it('takes the final count over the last report', () => {
    const m = started();
    report(m, [20, 21], 1, 59);
    m.send({ type: 'final', player: 0, count: 22 }, END + 10);
    m.send({ type: 'final', player: 1, count: 21 }, END + 20);
    expect(m.get().result).toBe('player1');
  });

  it('accepts a final that arrives a little early, not one sent long before', () => {
    const m = started();
    report(m, [5, 5], 1, 58);
    m.send({ type: 'final', player: 0, count: 6 }, END - 100);
    expect(m.get().players[0]).toMatchObject({ final: true, score: 6 });
    m.send({ type: 'final', player: 1, count: 6 }, END - 1500);
    expect(m.get().players[1]).toMatchObject({ final: false, score: 6 });
  });

  it('drops repeated or older sequence numbers and never lowers a count', () => {
    const m = started();
    m.send({ type: 'score', player: 0, count: 3, seq: 2 }, START + 1000);
    m.send({ type: 'score', player: 0, count: 5, seq: 2 }, START + 1100);
    m.send({ type: 'score', player: 0, count: 5, seq: 1 }, START + 1200);
    expect(m.get().players[0].score).toBe(3);
    m.send({ type: 'score', player: 0, count: 1, seq: 3 }, START + 2000);
    expect(m.get().players[0].score).toBe(3);
  });

  it('flags a clipped count', () => {
    const m = started();
    m.send({ type: 'score', player: 0, count: 500, seq: 1 }, START + 5000);
    expect(m.get().flagged).toBe(true);
    expect(m.get().players[0].score).toBeLessThan(40);
  });

  it('changes nothing after finishing', () => {
    const m = started();
    report(m, [9, 8], 1, 59);
    m.send({ type: 'tick' }, END + FINAL_SCORE_GRACE_MS);
    m.send({ type: 'final', player: 1, count: 12 }, END + FINAL_SCORE_GRACE_MS + 1);
    m.send({ type: 'leave', player: 0 }, END + FINAL_SCORE_GRACE_MS + 2);
    expect(m.get()).toMatchObject({ status: 'finished', result: 'player1' });
    expect(m.get().players[1].score).toBe(8);
  });
});

describe('abandonment (D23)', () => {
  it('freezes the count after 10 s of silence and the other keeps playing', () => {
    const m = started();
    report(m, [12, 9], 1, 25);
    report(m, [null, 9], 26, 34);
    expect(m.get().players[0].leftAt).toBeNull();
    report(m, [null, 9], 35, 35);
    expect(m.get().players[0]).toMatchObject({
      score: 12,
      leftAt: START + 25_000 + ABANDON_AFTER_MS,
    });
    expect(m.get().status).toBe('playing');
    expect(m.effects).toContainEqual({ type: 'opponentLeft', to: 1 });

    // Back again: nothing it says counts any more.
    m.send({ type: 'score', player: 0, count: 30, seq: 99 }, START + 35_500);
    expect(m.get().players[0].score).toBe(12);

    report(m, [null, 13], 36, 59);
    m.send({ type: 'final', player: 1, count: 13 }, END + 100);
    expect(m.get()).toMatchObject({
      status: 'finished',
      result: 'player2',
      endReason: 'opponent_left',
    });
  });

  it('is a draw if the one who stays does not pass the frozen count', () => {
    const m = started();
    report(m, [12, 12], 1, 20);
    m.send({ type: 'leave', player: 0 }, START + 20_500);
    report(m, [null, 12], 21, 59);
    m.send({ type: 'tick' }, END + FINAL_SCORE_GRACE_MS);
    expect(m.get().result).toBe('draw');
  });

  it('does not count a silence shorter than 10 s', () => {
    const m = started();
    report(m, [10, 10], 1, 20);
    report(m, [null, 10], 21, 28);
    report(m, [14, 10], 29, 29);
    expect(m.get().players[0]).toMatchObject({ leftAt: null, score: 14 });
  });

  it('does not count a silence that would complete after the end', () => {
    const m = started();
    report(m, [20, 20], 1, 55);
    report(m, [null, 20], 56, 59);
    m.send({ type: 'tick' }, END + FINAL_SCORE_GRACE_MS);
    expect(m.get().players[0].leftAt).toBeNull();
    expect(m.get().endReason).toBe('time');
  });

  it('cancels the match when both leave', () => {
    const m = started();
    report(m, [5, 5], 1, 10);
    m.send({ type: 'leave', player: 0 }, START + 11_000);
    m.send({ type: 'leave', player: 1 }, START + 12_000);
    expect(m.get()).toMatchObject({ status: 'cancelled', endReason: 'both_left', result: null });
  });

  it('cancels a match that everybody left, whenever somebody asks again', () => {
    const m = started();
    m.send({ type: 'tick' }, START + 3_600_000);
    expect(m.get()).toMatchObject({ status: 'cancelled', endReason: 'both_left' });
    expect(m.effects.map((e) => e.type)).toEqual(['countdown', 'cancelled']);
  });

  it('ignores leaving once the time is over', () => {
    const m = started();
    report(m, [10, 11], 1, 59);
    m.send({ type: 'leave', player: 1 }, END + 100);
    m.send({ type: 'tick' }, END + FINAL_SCORE_GRACE_MS);
    expect(m.get()).toMatchObject({ result: 'player2', endReason: 'time' });
  });
});
