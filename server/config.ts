/** Server-side limits and names. Client/server game rules live in shared/. */

export const API_PREFIX = '/api';
export const DEV_API_PORT = 3000;
export const BEARER_PREFIX = 'Bearer ';
/** How long the API waits for Realtime before giving up on a notice. */
export const NOTIFY_TIMEOUT_MS = 3000;
/** Friends (Plan 02). The per-minute limits against spam arrive with phase 9. */
export const FRIEND_LIMITS = {
  maxFriends: 200,
  maxPendingSent: 50,
  rejectionCooldownMs: 24 * 60 * 60 * 1000,
};
export const SEARCH_MAX_RESULTS = 20;
/** Postgres advisory lock that makes queue operations wait for each other. */
export const QUEUE_LOCK_KEY = 67_001;
