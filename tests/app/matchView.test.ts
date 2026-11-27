import { describe, expect, it } from 'vitest';
import type { MatchDto } from '../../shared/protocol';
import { mergeMatch } from '../../src/app/matchView';
import { abandonText, cancelText, formatTimer, frozenHint } from '../../src/ui/battleText';

const match: MatchDto = {
  id: '11111111-1111-4111-8111-111111111111',
  mode: 'random',
  status: 'playing',
  you: { ready: true, score: 5, seq: 5, final: false, left: false },
  opponent: {
    id: '22222222-2222-4222-8222-222222222222',
    username: 'Pepe_67',
    wins: 0,
    ready: true,
    score: 8,
    leftAt: null,
  },
  readyDeadline: 0,
  startsAt: 1000,
  endsAt: 61_000,
  result: null,
  endReason: null,
  stats: { wins: 0, losses: 0, draws: 0 },
};

describe('mergeMatch', () => {
  it('ignores an answer older than what is known', () => {
    const late = { ...match, status: 'waiting_ready' as const, startsAt: null, endsAt: null };
    expect(mergeMatch(match, late)).toMatchObject({ status: 'playing', startsAt: 1000 });
  });

  it('never lowers a score or brings back who left', () => {
    const gone = { ...match, opponent: { ...match.opponent, score: 12, leftAt: 20_000 } };
    const merged = mergeMatch(gone, match);
    expect(merged.opponent).toMatchObject({ score: 12, leftAt: 20_000 });
  });

  it('takes the final answer as it is', () => {
    const finished = {
      ...match,
      status: 'finished' as const,
      result: 'loss' as const,
      opponent: { ...match.opponent, score: 7 },
    };
    expect(mergeMatch(match, finished)).toBe(finished);
    expect(mergeMatch(finished, match).status).toBe('finished');
  });
});

describe('battle texts', () => {
  it('formats the timer from 0:60 to 0:00', () => {
    expect(formatTimer(60_000)).toBe('0:60');
    expect(formatTimer(59_000)).toBe('0:59');
    expect(formatTimer(8001)).toBe('0:09');
    expect(formatTimer(-5)).toBe('0:00');
  });

  it('says what it takes to beat who left', () => {
    expect(frozenHint(12, 12)).toBe('Supera sus 12 para ganar');
    expect(frozenHint(13, 12)).toBe('¡Vas ganando!');
  });

  it('tells who left and when, and why nothing counts', () => {
    expect(abandonText(match)).toBeNull();
    const gone = { ...match, opponent: { ...match.opponent, leftAt: 26_000 } };
    expect(abandonText(gone)).toBe('Pepe_67 abandonó a los 25 s');
    expect(cancelText('ready_timeout')).toContain('No cuenta para nadie');
  });
});
