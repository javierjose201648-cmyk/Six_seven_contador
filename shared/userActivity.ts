/**
 * What a user is doing right now (Plan 05): only one of these at a time. Pure: the facts come from
 * the database, not from presence.
 */
export type UserActivity = 'free' | 'queue' | 'inviting' | 'match';

export interface ActivityFacts {
  inMatch: boolean;
  inQueue: boolean;
  /** I sent an invitation that is still pending (phase 8). */
  hasSentInvite: boolean;
}

export function activityOf({ inMatch, inQueue, hasSentInvite }: ActivityFacts): UserActivity {
  if (inMatch) return 'match';
  if (inQueue) return 'queue';
  return hasSentInvite ? 'inviting' : 'free';
}

/** Joining again while already waiting is allowed: it keeps the place in the line. */
export const canJoinQueue = (activity: UserActivity): boolean =>
  activity === 'free' || activity === 'queue';
