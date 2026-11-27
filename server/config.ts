/** Server-side limits and names. Client/server game rules live in shared/. */

export const API_PREFIX = '/api';
export const DEV_API_PORT = 3000;
export const BEARER_PREFIX = 'Bearer ';
/** How long the API waits for Realtime before giving up on a notice. */
export const NOTIFY_TIMEOUT_MS = 3000;
/** Friends (Plan 02). */
export const FRIEND_LIMITS = {
  maxFriends: 200,
  maxPendingSent: 50,
  rejectionCooldownMs: 24 * 60 * 60 * 1000,
};
export const SEARCH_MAX_RESULTS = 20;
export interface RateRule {
  limit: number;
  windowMs: number;
}
/** Against spam (Plan 08 §4). Registration counts accounts per address; the rest, per user. */
export const RATE_LIMITS = {
  register: { limit: 3, windowMs: 60 * 60 * 1000 },
  search: { limit: 30, windowMs: 60 * 1000 },
  friendRequest: { limit: 20, windowMs: 60 * 60 * 1000 },
  invite: { limit: 5, windowMs: 60 * 1000 },
  score: { limit: 3, windowMs: 1000 },
} satisfies Record<string, RateRule>;
/** Every body of this API is tiny. */
export const MAX_BODY_BYTES = 4 * 1024;
/** Postgres advisory lock that makes queue operations wait for each other. */
export const QUEUE_LOCK_KEY = 67_001;
