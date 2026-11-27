/** Rules of a match, shared by the client and the server (Plans 04 and 08). */

export const MATCH_DURATION_MS = 60_000;
/** The 3… 2… 1… */
export const COUNTDOWN_MS = 3000;
/** Time for the countdown notice to reach both players before the 3. */
export const COUNTDOWN_LEAD_MS = 1500;
/** Time for both players to say they are ready. */
export const READY_TIMEOUT_MS = 20_000;
/** Live count through Realtime (only for display). */
export const LIVE_SCORE_INTERVAL_MS = 500;
/** Official count to the API (also means "still here"). */
export const SCORE_REPORT_INTERVAL_MS = 1000;
/** Wait after the end for both final counts. */
export const FINAL_SCORE_GRACE_MS = 3000;
/** Without any report for this long while playing, the player has left (D23). */
export const ABANDON_AFTER_MS = 10_000;
/** A final count is taken as such only this close to the end: client clocks are not exact. */
export const FINAL_EARLY_TOLERANCE_MS = 1000;

/** A battle invitation to a friend expires after this long. */
export const INVITE_TTL_MS = 30_000;
/** Letters needed before searching for users. */
export const SEARCH_MIN_CHARS = 2;

/** How often a player in the random queue says "still waiting". */
export const QUEUE_HEARTBEAT_MS = 5000;
/** Without a heartbeat for this long, they are out of the queue. */
export const QUEUE_STALE_MS = 15_000;

/**
 * Fastest believable counting, in six sevens per second. The fastest recording
 * (tests/fixtures/muy-rapida_26.json) holds 3 per second for 10 s; this is 50 % above it.
 */
export const MAX_COUNT_RATE = 4.5;
/** Slack over the rate for reports that arrive bunched together. */
export const COUNT_RATE_MARGIN = 5;
