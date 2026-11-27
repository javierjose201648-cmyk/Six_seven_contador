import { describe, expect, it } from 'vitest';
import { matchNoticeSchema, userNoticeSchema } from '../../shared/protocol';

const ID = '11111111-1111-4111-8111-111111111111';

const accepted = [
  {
    type: 'match.found',
    matchId: ID,
    mode: 'random',
    opponent: { username: 'Pepe_67', wins: 3 },
    readyDeadline: 1_700_000_000_000,
  },
  { type: 'match.countdown', matchId: ID, startsAt: 1, endsAt: 2 },
  { type: 'match.opponentLeft', matchId: ID, frozenScore: 12 },
  {
    type: 'match.ended',
    matchId: ID,
    result: 'draw',
    yourScore: 15,
    opponentScore: 15,
    reason: 'time',
    stats: { wins: 0, losses: 0, draws: 1 },
  },
  { type: 'match.cancelled', matchId: ID, reason: 'ready_timeout' },
];

describe('notices for user:<id>', () => {
  it.each(accepted)('accepts $type', (notice) => {
    expect(userNoticeSchema.parse(notice)).toEqual(notice);
  });

  it('rejects unknown types, missing data and wrong values', () => {
    for (const notice of [
      { type: 'match.hacked', matchId: ID },
      { type: 'match.opponentLeft', matchId: ID },
      { type: 'match.opponentLeft', matchId: ID, frozenScore: -1 },
      { type: 'match.countdown', matchId: 'x', startsAt: 1, endsAt: 2 },
      'match.found',
    ]) {
      expect(userNoticeSchema.safeParse(notice).success).toBe(false);
    }
  });
});

describe('notices for match:<id>', () => {
  it('accepts a whole, non-negative score only', () => {
    const score = { type: 'score', userId: ID, count: 7 };
    expect(matchNoticeSchema.parse(score)).toEqual(score);
    for (const count of [-1, 1.5, '7', undefined]) {
      expect(matchNoticeSchema.safeParse({ ...score, count }).success).toBe(false);
    }
  });
});
