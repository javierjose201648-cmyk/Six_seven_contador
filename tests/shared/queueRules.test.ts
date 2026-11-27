import { describe, expect, it } from 'vitest';
import { QUEUE_STALE_MS } from '../../shared/gameRules';
import { isWaiting, pickOpponent, returnsToQueue } from '../../shared/queueRules';
import type { QueueEntry } from '../../shared/queueRules';

const NOW = 100_000;

const entry = (userId: string, joinedAt: number, more: Partial<QueueEntry> = {}): QueueEntry => ({
  userId,
  joinedAt,
  lastSeenAt: NOW,
  lastOpponentId: null,
  ...more,
});

const me = entry('me', NOW);

describe('isWaiting', () => {
  it('drops whoever has not been heard from for 15 s', () => {
    const seen = (ago: number) => entry('a', 0, { lastSeenAt: NOW - ago });
    expect(isWaiting(seen(QUEUE_STALE_MS - 1), NOW)).toBe(true);
    expect(isWaiting(seen(QUEUE_STALE_MS), NOW)).toBe(false);
  });
});

describe('pickOpponent', () => {
  it('takes whoever has waited longest', () => {
    const entries = [entry('late', 3000), entry('first', 1000), entry('second', 2000)];
    expect(pickOpponent(me, entries, NOW)?.userId).toBe('first');
  });

  it('never pairs me with myself, with nobody or with somebody gone', () => {
    expect(pickOpponent(me, [me], NOW)).toBeNull();
    expect(pickOpponent(me, [], NOW)).toBeNull();
    const gone = entry('gone', 0, { lastSeenAt: NOW - QUEUE_STALE_MS });
    expect(pickOpponent(me, [gone], NOW)).toBeNull();
  });

  it('skips the last rival when somebody else is waiting, whoever remembers it', () => {
    const entries = [entry('rival', 1000), entry('other', 2000)];
    expect(pickOpponent({ ...me, lastOpponentId: 'rival' }, entries, NOW)?.userId).toBe('other');
    const remembers = [entry('rival', 1000, { lastOpponentId: 'me' }), entry('other', 2000)];
    expect(pickOpponent(me, remembers, NOW)?.userId).toBe('other');
  });

  it('repeats the rival when there is nobody else', () => {
    const again = { ...me, lastOpponentId: 'rival' };
    expect(pickOpponent(again, [entry('rival', 1000)], NOW)?.userId).toBe('rival');
  });
});

describe('returnsToQueue', () => {
  it('sends back only who was ready in a random match that never started', () => {
    expect(returnsToQueue('random', 'ready_timeout', true)).toBe(true);
    expect(returnsToQueue('random', 'ready_timeout', false)).toBe(false);
    expect(returnsToQueue('friend', 'ready_timeout', true)).toBe(false);
    expect(returnsToQueue('random', 'cancelled_before_start', true)).toBe(false);
    expect(returnsToQueue('random', 'time', true)).toBe(false);
  });
});
