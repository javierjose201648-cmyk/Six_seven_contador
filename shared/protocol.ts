import { z } from 'zod';
import type { EndReason, MatchMode, MatchStatus } from './matchMachine.js';
import type { Outcome } from './matchResult.js';
import { PASSWORD_MAX, USERNAME_MAX } from './username.js';

/** Wire format of the API. Validation of the username/password rules lives in shared/username.ts. */

export const registerRequestSchema = z.object({
  // Loose size bounds only; the real rules produce specific error codes in the route.
  username: z.string().max(USERNAME_MAX * 4),
  password: z.string().max(PASSWORD_MAX * 4),
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

export interface UserDto {
  id: string;
  username: string;
  wins: number;
  losses: number;
  draws: number;
}

export interface PublicProfileDto {
  /** Matches the presence of the `lobby` channel. */
  id: string;
  username: string;
  wins: number;
  losses: number;
  draws: number;
  createdAt: string;
}

export interface RegisterResponse {
  user: UserDto;
}

export interface MeResponse {
  user: UserDto;
  /** Lets the client return to a match after a reload. */
  activeMatch: { id: string } | null;
}

// --- Random battle queue (Plan 05) ---

/**
 * Answer of every queue route: either I already have a match, or I am waiting since `since` (server
 * clock), or I am not in the queue.
 */
export type QueueResponse = { matched: { id: string } } | { waiting: { since: number } | null };

// --- Matches (Plan 04) ---

/** A match as one of its players sees it. Times are in ms on the server clock. */
export interface MatchDto {
  id: string;
  mode: MatchMode;
  status: MatchStatus;
  you: { ready: boolean; score: number; seq: number; final: boolean; left: boolean };
  opponent: {
    id: string;
    username: string;
    wins: number;
    ready: boolean;
    score: number;
    /** When they left during the match, or null. */
    leftAt: number | null;
  };
  readyDeadline: number;
  startsAt: number | null;
  endsAt: number | null;
  result: Outcome | null;
  endReason: EndReason | null;
  /** My record now (it already includes this match once finished). */
  stats: { wins: number; losses: number; draws: number };
}

/** Loose bound; the believable limit is applied by shared/scoreValidator.ts. */
const reportedCount = z.int().min(0).max(100_000);
export const scoreRequestSchema = z.object({ count: reportedCount, seq: z.int().positive() });
export type ScoreRequest = z.infer<typeof scoreRequestSchema>;
export const finalRequestSchema = z.object({ count: reportedCount });
export type FinalRequest = z.infer<typeof finalRequestSchema>;

export const ERROR_CODES = [
  'invalid_username',
  'weak_password',
  'username_taken',
  'unauthorized',
  'not_found',
  'invalid_request',
  'internal_error',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ApiErrorBody {
  error: { code: ErrorCode; message: string };
}

export const timeResponseSchema = z.object({ serverTime: z.number() });
export type TimeResponse = z.infer<typeof timeResponseSchema>;

// --- Realtime (Plan 03) ---

/** Private channels. Who may listen or write is decided by supabase/migrations/0003_realtime.sql. */
export const LOBBY_CHANNEL = 'lobby';
export const userChannel = (userId: string) => `user:${userId}`;
export const matchChannel = (matchId: string) => `match:${matchId}`;
/** Broadcast event of every message; the payload's `type` says which one it is. */
export const NOTICE_EVENT = 'notice';

const id = z.uuid();
const score = z.int().nonnegative();
/** Milliseconds since 1970 on the server clock. */
const serverTime = z.number().nonnegative();
const record = z.object({ wins: score, losses: score, draws: score });

/** Sent by the API to `user:<id>`. Friend and battle notices arrive with phase 8. */
export const userNoticeSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('match.found'),
    matchId: id,
    mode: z.enum(['friend', 'random']),
    opponent: z.object({ username: z.string(), wins: score }),
    readyDeadline: serverTime,
  }),
  z.object({
    type: z.literal('match.countdown'),
    matchId: id,
    startsAt: serverTime,
    endsAt: serverTime,
  }),
  z.object({ type: z.literal('match.opponentLeft'), matchId: id, frozenScore: score }),
  z.object({
    type: z.literal('match.ended'),
    matchId: id,
    result: z.enum(['win', 'loss', 'draw']),
    yourScore: score,
    opponentScore: score,
    reason: z.enum(['time', 'opponent_left']),
    stats: record,
  }),
  z.object({
    type: z.literal('match.cancelled'),
    matchId: id,
    reason: z.enum(['ready_timeout', 'cancelled_before_start', 'both_left']),
  }),
]);
export type UserNotice = z.infer<typeof userNoticeSchema>;

/** Travels on `match:<id>`. Only for display: the official score goes through the API. */
export const matchNoticeSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('score'), userId: id, count: score }),
]);
export type MatchNotice = z.infer<typeof matchNoticeSchema>;

/** What each tab announces in the presence of `lobby`. */
export const lobbyPresenceSchema = z.object({
  userId: id,
  status: z.enum(['idle', 'queue', 'match']),
  /** Tells two tabs of the same user apart; the newest one keeps playing. */
  tabId: z.string().min(1).max(64),
  openedAt: serverTime,
});
export type LobbyPresence = z.infer<typeof lobbyPresenceSchema>;
