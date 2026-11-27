import { describe, expect, it } from 'vitest';
import { INVITE_TTL_MS } from '../../shared/gameRules';
import { answerInvite, decideCreate, statusAt } from '../../shared/inviteRules';
import type { CreateInviteFacts, Invite } from '../../shared/inviteRules';

const NOW = 1_000_000;
const invite = (changes: Partial<Invite> = {}): Invite => ({
  id: 'i1',
  fromUserId: 'ana',
  toUserId: 'beto',
  status: 'pending',
  expiresAt: NOW + INVITE_TTL_MS,
  ...changes,
});
const FACTS: CreateInviteFacts = {
  fromId: 'ana',
  toId: 'beto',
  areFriends: true,
  fromInMatch: false,
  toInMatch: false,
  sent: null,
  received: null,
};
const create = (changes: Partial<CreateInviteFacts> = {}) =>
  decideCreate({ ...FACTS, ...changes }, NOW);

describe('statusAt', () => {
  it('expires a pending invitation at its deadline', () => {
    expect(statusAt(invite(), NOW + INVITE_TTL_MS - 1)).toBe('pending');
    expect(statusAt(invite(), NOW + INVITE_TTL_MS)).toBe('expired');
    expect(statusAt(invite({ status: 'accepted' }), NOW + INVITE_TTL_MS)).toBe('accepted');
  });
});

describe('decideCreate', () => {
  it('invites a free friend for 30 s', () => {
    expect(create()).toEqual({ action: 'create', expiresAt: NOW + 30_000 });
  });

  it('says why it cannot', () => {
    const error = (changes: Partial<CreateInviteFacts>) => {
      const decision = create(changes);
      return decision.action === 'reject' ? decision.error : decision.action;
    };
    expect(error({ toId: 'ana' })).toBe('invalid_request');
    expect(error({ areFriends: false })).toBe('not_friends');
    expect(error({ fromInMatch: true })).toBe('match_busy');
    expect(error({ toInMatch: true })).toBe('match_busy');
    expect(error({ sent: invite({ toUserId: 'carla' }) })).toBe('invite_pending');
  });

  it('keeps the invitation already sent to the same friend', () => {
    expect(create({ sent: invite() })).toEqual({ action: 'existing', inviteId: 'i1' });
  });

  it('accepts theirs when both invite each other', () => {
    const received = invite({ id: 'i2', fromUserId: 'beto', toUserId: 'ana' });
    expect(create({ received })).toEqual({ action: 'accept', inviteId: 'i2' });
    expect(create({ received, sent: invite({ toUserId: 'carla' }) })).toEqual({
      action: 'accept',
      inviteId: 'i2',
    });
  });

  it('forgets expired invitations', () => {
    const old = { expiresAt: NOW };
    expect(create({ sent: invite({ ...old, toUserId: 'carla' }) }).action).toBe('create');
    expect(create({ received: invite({ ...old, fromUserId: 'beto' }) }).action).toBe('create');
  });
});

describe('answerInvite', () => {
  it('lets the invited one accept or decline, and the sender cancel', () => {
    expect(answerInvite(invite(), 'beto', 'accept', NOW)).toEqual({ status: 'accepted' });
    expect(answerInvite(invite(), 'beto', 'decline', NOW)).toEqual({ status: 'declined' });
    expect(answerInvite(invite(), 'ana', 'cancel', NOW)).toEqual({ status: 'cancelled' });
  });

  it('hides it from anybody else', () => {
    expect(answerInvite(invite(), 'ana', 'accept', NOW)).toEqual({ error: 'not_found' });
    expect(answerInvite(invite(), 'beto', 'cancel', NOW)).toEqual({ error: 'not_found' });
    expect(answerInvite(invite(), 'carla', 'decline', NOW)).toEqual({ error: 'not_found' });
  });

  it('does not answer twice nor after 30 s', () => {
    const gone = { error: 'invite_gone' };
    for (const status of ['accepted', 'declined', 'cancelled', 'expired'] as const) {
      expect(answerInvite(invite({ status }), 'beto', 'accept', NOW)).toEqual(gone);
    }
    expect(answerInvite(invite(), 'beto', 'accept', NOW + INVITE_TTL_MS)).toEqual(gone);
  });
});
