/** The life of a battle invitation between friends (Plan 05 A). Pure. */
import { INVITE_TTL_MS } from './gameRules.js';

export type InviteStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';
export type InviteAnswer = 'accept' | 'decline' | 'cancel';

export interface Invite {
  id: string;
  fromUserId: string;
  toUserId: string;
  status: InviteStatus;
  expiresAt: number;
}

/** A pending invitation past its deadline has expired, even if nobody wrote it down. */
export const statusAt = (invite: Invite, now: number): InviteStatus =>
  invite.status === 'pending' && now >= invite.expiresAt ? 'expired' : invite.status;

export type CreateInviteError = 'invalid_request' | 'not_friends' | 'match_busy' | 'invite_pending';

export type CreateInviteDecision =
  | { action: 'create'; expiresAt: number }
  /** They had already invited me: this accepts theirs. */
  | { action: 'accept'; inviteId: string }
  /** I had already invited them: the same invitation goes on. */
  | { action: 'existing'; inviteId: string }
  | { action: 'reject'; error: CreateInviteError };

export interface CreateInviteFacts {
  fromId: string;
  toId: string;
  areFriends: boolean;
  fromInMatch: boolean;
  toInMatch: boolean;
  /** The pending invitation I sent, to anybody. */
  sent: Invite | null;
  /** A pending invitation from `toId` to me. */
  received: Invite | null;
}

export function decideCreate(facts: CreateInviteFacts, now: number): CreateInviteDecision {
  const reject = (error: CreateInviteError): CreateInviteDecision => ({ action: 'reject', error });
  const alive = (invite: Invite | null) =>
    invite && statusAt(invite, now) === 'pending' ? invite : null;
  if (facts.fromId === facts.toId) return reject('invalid_request');
  if (!facts.areFriends) return reject('not_friends');
  if (facts.fromInMatch || facts.toInMatch) return reject('match_busy');
  const received = alive(facts.received);
  if (received) return { action: 'accept', inviteId: received.id };
  const sent = alive(facts.sent);
  if (sent) {
    return sent.toUserId === facts.toId
      ? { action: 'existing', inviteId: sent.id }
      : reject('invite_pending');
  }
  return { action: 'create', expiresAt: now + INVITE_TTL_MS };
}

export type AnswerDecision =
  | { status: 'accepted' | 'declined' | 'cancelled' }
  | { error: 'not_found' | 'invite_gone' };

const ANSWERED = { accept: 'accepted', decline: 'declined', cancel: 'cancelled' } as const;

/** Only the invited one accepts or declines; only the one who invited cancels. */
export function answerInvite(
  invite: Invite,
  actorId: string,
  answer: InviteAnswer,
  now: number,
): AnswerDecision {
  const owner = answer === 'cancel' ? invite.fromUserId : invite.toUserId;
  // Somebody else's invitation looks like one that does not exist.
  if (actorId !== owner) return { error: 'not_found' };
  if (statusAt(invite, now) !== 'pending') return { error: 'invite_gone' };
  return { status: ANSWERED[answer] };
}
