import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { InviteStatus } from '../../shared/inviteRules.js';
import type { EndReason, MatchMode, MatchStatus } from '../../shared/matchMachine.js';
import type { MatchResult } from '../../shared/matchResult.js';

/** Mirrors supabase/migrations/0001_profiles.sql. Keep both in sync. */
export const profiles = pgTable(
  'profiles',
  {
    id: uuid('id').primaryKey(),
    username: text('username').notNull(),
    usernameLower: text('username_lower').notNull().unique(),
    wins: integer('wins').notNull().default(0),
    losses: integer('losses').notNull().default(0),
    draws: integer('draws').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('profiles_username_prefix_idx').on(table.usernameLower)],
);

export type Profile = typeof profiles.$inferSelect;

const time = (name: string) => timestamp(name, { withTimezone: true });

/** Mirrors supabase/migrations/0004_matches.sql (indexes and checks live only there). */
export const matches = pgTable('matches', {
  id: uuid('id').primaryKey().defaultRandom(),
  mode: text('mode').$type<MatchMode>().notNull(),
  status: text('status').$type<MatchStatus>().notNull(),
  /** Null once that account is deleted (0007_hardening.sql). */
  player1Id: uuid('player1_id'),
  player2Id: uuid('player2_id'),
  player1Ready: boolean('player1_ready').notNull().default(false),
  player2Ready: boolean('player2_ready').notNull().default(false),
  player1Score: integer('player1_score').notNull().default(0),
  player2Score: integer('player2_score').notNull().default(0),
  player1Seq: integer('player1_seq').notNull().default(0),
  player2Seq: integer('player2_seq').notNull().default(0),
  player1SeenAt: time('player1_seen_at'),
  player2SeenAt: time('player2_seen_at'),
  player1Final: boolean('player1_final').notNull().default(false),
  player2Final: boolean('player2_final').notNull().default(false),
  player1LeftAt: time('player1_left_at'),
  player2LeftAt: time('player2_left_at'),
  readyDeadline: time('ready_deadline').notNull(),
  startsAt: time('starts_at'),
  endsAt: time('ends_at'),
  result: text('result').$type<MatchResult>(),
  endReason: text('end_reason').$type<EndReason>(),
  flagged: boolean('flagged').notNull().default(false),
  createdAt: time('created_at').notNull().defaultNow(),
  finishedAt: time('finished_at'),
  /** Added by 0006_queue.sql; not part of the match state. */
  player1QueuedAt: time('player1_queued_at'),
  player2QueuedAt: time('player2_queued_at'),
});

export type MatchRow = typeof matches.$inferSelect;

/** Mirrors supabase/migrations/0002_friends.sql (indexes and checks live only there). */
export const friendRequests = pgTable('friend_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  fromUserId: uuid('from_user_id').notNull(),
  toUserId: uuid('to_user_id').notNull(),
  status: text('status').$type<'pending' | 'accepted' | 'rejected' | 'cancelled'>().notNull(),
  createdAt: time('created_at').notNull().defaultNow(),
  respondedAt: time('responded_at'),
});

export const friendships = pgTable(
  'friendships',
  {
    userLowId: uuid('user_low_id').notNull(),
    userHighId: uuid('user_high_id').notNull(),
    createdAt: time('created_at').notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userLowId, table.userHighId] })],
);

/** Mirrors supabase/migrations/0005_invites.sql. */
export const battleInvites = pgTable('battle_invites', {
  id: uuid('id').primaryKey().defaultRandom(),
  fromUserId: uuid('from_user_id').notNull(),
  toUserId: uuid('to_user_id').notNull(),
  status: text('status').$type<InviteStatus>().notNull(),
  expiresAt: time('expires_at').notNull(),
  matchId: uuid('match_id'),
  createdAt: time('created_at').notNull().defaultNow(),
});

/** Mirrors supabase/migrations/0006_queue.sql. */
export const queueEntries = pgTable('queue_entries', {
  userId: uuid('user_id').primaryKey(),
  joinedAt: time('joined_at').notNull(),
  lastSeenAt: time('last_seen_at').notNull(),
  lastOpponentId: uuid('last_opponent_id'),
});

/** Mirrors supabase/migrations/0007_hardening.sql. */
export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  windowStart: time('window_start').notNull(),
  count: integer('count').notNull(),
});
