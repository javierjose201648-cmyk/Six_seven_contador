import { describe, expect, it } from 'vitest';
import {
  isReplaced,
  parsePresence,
  presenceByUser,
  visiblePresence,
} from '../../shared/presence';
import type { LobbyPresence } from '../../shared/protocol';

const ANA = '11111111-1111-4111-8111-111111111111';
const BETO = '22222222-2222-4222-8222-222222222222';

const tab = (userId: string, tabId: string, openedAt: number): LobbyPresence => ({
  userId,
  tabId,
  openedAt,
  status: 'idle',
});

describe('parsePresence', () => {
  it('flattens the channel state and drops malformed entries', () => {
    const state = {
      [ANA]: [{ ...tab(ANA, 'a', 1), presence_ref: 'x' }],
      junk: [{ userId: 'not-an-id' }, null],
    };
    expect(parsePresence(state)).toEqual([tab(ANA, 'a', 1)]);
  });

  it('lists each online user once, with what their newest tab does', () => {
    const entries: LobbyPresence[] = [
      { ...tab(ANA, 'b', 2), status: 'match' },
      tab(ANA, 'a', 1),
      { ...tab(BETO, 'c', 3), status: 'queue' },
    ];
    expect([...presenceByUser(entries)]).toEqual([
      [ANA, 'match'],
      [BETO, 'queue'],
    ]);
  });
});

describe('visiblePresence', () => {
  const online = new Map([
    [ANA, 'idle' as const],
    [BETO, 'queue' as const],
  ]);

  it('shows my friends and myself', () => {
    expect(visiblePresence(online, BETO, ANA, new Set([BETO]))).toBe('queue');
    expect(visiblePresence(online, ANA, ANA, new Set())).toBe('idle');
    expect(visiblePresence(new Map(), BETO, ANA, new Set([BETO]))).toBe('offline');
  });

  it('says nothing about anybody else', () => {
    expect(visiblePresence(online, BETO, ANA, new Set())).toBeNull();
  });
});

describe('isReplaced', () => {
  const old = tab(ANA, 'a', 100);
  const newer = tab(ANA, 'b', 200);

  it('stops the older tab and keeps the newer one', () => {
    expect(isReplaced([old, newer], old)).toBe(true);
    expect(isReplaced([old, newer], newer)).toBe(false);
  });

  it('ignores myself and other users', () => {
    expect(isReplaced([old, tab(BETO, 'z', 999)], old)).toBe(false);
  });

  it('keeps exactly one of two tabs opened at the same instant', () => {
    const a = tab(ANA, 'a', 100);
    const b = tab(ANA, 'b', 100);
    expect([isReplaced([a, b], a), isReplaced([a, b], b)]).toEqual([true, false]);
  });
});
