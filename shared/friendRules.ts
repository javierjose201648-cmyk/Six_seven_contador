/** What may happen between two users (Plan 02). Pure: relation, facts and time in; effect out. */

/** From the point of view of the user who is looking. */
export type Relation = 'self' | 'none' | 'outgoing' | 'incoming' | 'friends';
export type FriendAction = 'send' | 'accept' | 'reject' | 'cancel' | 'remove';
export type FriendError =
  | 'invalid_request'
  | 'not_found'
  | 'request_cooldown'
  | 'friend_limit'
  | 'pending_limit';

/** `none`: already as asked, nothing to change. */
export type FriendDecision =
  | { effect: 'create' | 'accept' | 'reject' | 'cancel' | 'remove' | 'none' }
  | { error: FriendError };

export interface FriendLimits {
  maxFriends: number;
  maxPendingSent: number;
  /** How long a rejected request keeps me from sending another. */
  rejectionCooldownMs: number;
}

export interface FriendFacts {
  now: number;
  /** When they last rejected a request of mine, or null. */
  rejectedAt: number | null;
  myFriends: number;
  theirFriends: number;
  /** Requests I sent that are still pending. */
  myPendingSent: number;
}

export function relationOf(facts: {
  me: string;
  other: string;
  areFriends: boolean;
  /** Who sent the pending request between the two, if there is one. */
  pendingFrom: string | null;
}): Relation {
  if (facts.me === facts.other) return 'self';
  if (facts.areFriends) return 'friends';
  if (facts.pendingFrom === null) return 'none';
  return facts.pendingFrom === facts.me ? 'outgoing' : 'incoming';
}

export function decideFriend(
  relation: Relation,
  action: FriendAction,
  facts: FriendFacts,
  limits: FriendLimits,
): FriendDecision {
  if (relation === 'self') return { error: 'invalid_request' };
  const full = facts.myFriends >= limits.maxFriends || facts.theirFriends >= limits.maxFriends;
  const accept: FriendDecision = full ? { error: 'friend_limit' } : { effect: 'accept' };

  switch (action) {
    case 'send': {
      // Both asked each other: they are friends.
      if (relation === 'incoming') return accept;
      if (relation !== 'none') return { effect: 'none' };
      const { now, rejectedAt } = facts;
      if (rejectedAt !== null && now - rejectedAt < limits.rejectionCooldownMs) {
        return { error: 'request_cooldown' };
      }
      if (facts.myFriends >= limits.maxFriends) return { error: 'friend_limit' };
      if (facts.myPendingSent >= limits.maxPendingSent) return { error: 'pending_limit' };
      return { effect: 'create' };
    }
    case 'accept':
      if (relation === 'incoming') return accept;
      return relation === 'friends' ? { effect: 'none' } : { error: 'not_found' };
    case 'reject':
      return relation === 'incoming' ? { effect: 'reject' } : { error: 'not_found' };
    case 'cancel':
      return relation === 'outgoing' ? { effect: 'cancel' } : { error: 'not_found' };
    case 'remove':
      return relation === 'friends' ? { effect: 'remove' } : { error: 'not_found' };
  }
}
