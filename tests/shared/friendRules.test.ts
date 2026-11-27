import { describe, expect, it } from 'vitest';
import { decideFriend, relationOf } from '../../shared/friendRules';
import type { FriendAction, FriendFacts, Relation } from '../../shared/friendRules';

const DAY = 24 * 60 * 60 * 1000;
const LIMITS = { maxFriends: 3, maxPendingSent: 2, rejectionCooldownMs: DAY };
const FACTS: FriendFacts = {
  now: 10 * DAY,
  rejectedAt: null,
  myFriends: 0,
  theirFriends: 0,
  myPendingSent: 0,
};

const decide = (relation: Relation, action: FriendAction, facts: Partial<FriendFacts> = {}) =>
  decideFriend(relation, action, { ...FACTS, ...facts }, LIMITS);

describe('relationOf', () => {
  const base = { me: 'a', other: 'b', areFriends: false, pendingFrom: null };

  it('reads how two users stand', () => {
    expect(relationOf(base)).toBe('none');
    expect(relationOf({ ...base, pendingFrom: 'a' })).toBe('outgoing');
    expect(relationOf({ ...base, pendingFrom: 'b' })).toBe('incoming');
    expect(relationOf({ ...base, areFriends: true })).toBe('friends');
    expect(relationOf({ ...base, other: 'a' })).toBe('self');
  });
});

describe('decideFriend', () => {
  // Every relation × every action.
  const table: Record<Relation, Record<FriendAction, string>> = {
    self: {
      send: 'invalid_request',
      accept: 'invalid_request',
      reject: 'invalid_request',
      cancel: 'invalid_request',
      remove: 'invalid_request',
    },
    none: {
      send: 'create',
      accept: 'not_found',
      reject: 'not_found',
      cancel: 'not_found',
      remove: 'not_found',
    },
    outgoing: {
      send: 'none',
      accept: 'not_found',
      reject: 'not_found',
      cancel: 'cancel',
      remove: 'not_found',
    },
    incoming: {
      send: 'accept',
      accept: 'accept',
      reject: 'reject',
      cancel: 'not_found',
      remove: 'not_found',
    },
    friends: {
      send: 'none',
      accept: 'none',
      reject: 'not_found',
      cancel: 'not_found',
      remove: 'remove',
    },
  };

  for (const [relation, actions] of Object.entries(table)) {
    for (const [action, expected] of Object.entries(actions)) {
      it(`${relation} + ${action} = ${expected}`, () => {
        const result = decide(relation as Relation, action as FriendAction);
        expect('effect' in result ? result.effect : result.error).toBe(expected);
      });
    }
  }

  it('keeps a rejected sender waiting 24 h', () => {
    const rejectedAt = FACTS.now - DAY + 1;
    expect(decide('none', 'send', { rejectedAt })).toEqual({ error: 'request_cooldown' });
    expect(decide('none', 'send', { rejectedAt: FACTS.now - DAY })).toEqual({ effect: 'create' });
    // The one who rejected may still change their mind and be asked back.
    expect(decide('incoming', 'send', { rejectedAt })).toEqual({ effect: 'accept' });
  });

  it('applies the limits', () => {
    expect(decide('none', 'send', { myPendingSent: 2 })).toEqual({ error: 'pending_limit' });
    expect(decide('none', 'send', { myFriends: 3 })).toEqual({ error: 'friend_limit' });
    for (const full of [{ myFriends: 3 }, { theirFriends: 3 }]) {
      expect(decide('incoming', 'accept', full)).toEqual({ error: 'friend_limit' });
      expect(decide('incoming', 'send', full)).toEqual({ error: 'friend_limit' });
      expect(decide('incoming', 'reject', full)).toEqual({ effect: 'reject' });
    }
  });
});
