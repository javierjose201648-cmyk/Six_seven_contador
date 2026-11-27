import { describe, expect, it } from 'vitest';
import { activityOf, canJoinQueue } from '../../shared/userActivity';

const NOTHING = { inMatch: false, inQueue: false, hasSentInvite: false };

describe('activityOf', () => {
  it('puts a match above the queue, and the queue above an invitation', () => {
    expect(activityOf(NOTHING)).toBe('free');
    expect(activityOf({ ...NOTHING, hasSentInvite: true })).toBe('inviting');
    expect(activityOf({ ...NOTHING, hasSentInvite: true, inQueue: true })).toBe('queue');
    expect(activityOf({ inMatch: true, inQueue: true, hasSentInvite: true })).toBe('match');
  });

  it('lets only a free or already waiting user join the queue', () => {
    expect(canJoinQueue('free')).toBe(true);
    expect(canJoinQueue('queue')).toBe(true);
    expect(canJoinQueue('inviting')).toBe(false);
    expect(canJoinQueue('match')).toBe(false);
  });
});
