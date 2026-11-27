import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { createApp } from '../../server/app';
import type { AuthProvider, CreateUserResult } from '../../server/auth/provider';
import type { Notifier } from '../../server/realtime/notify';
import type { MatchNotice, UserNotice } from '../../shared/protocol';

const MIGRATIONS = join(import.meta.dirname, '../../supabase/migrations');

/** Stands in for Supabase Auth: accounts in memory, tokens are `token-<id>`. */
export class FakeAuth implements AuthProvider {
  readonly users = new Map<string, string>();
  private readonly expired = new Set<string>();

  constructor(private readonly pg: PGlite) {}

  async verifyToken(token: string): Promise<string | null> {
    const id = token.replace(/^token-/, '');
    return this.users.has(id) && !this.expired.has(token) ? id : null;
  }

  async createUser(email: string): Promise<CreateUserResult> {
    if ([...this.users.values()].includes(email)) return { ok: false, reason: 'exists' };
    const id = crypto.randomUUID();
    this.users.set(id, email);
    await this.pg.query('insert into auth.users (id) values ($1)', [id]);
    return { ok: true, id };
  }

  async deleteUser(id: string): Promise<void> {
    this.users.delete(id);
    await this.pg.query('delete from auth.users where id = $1', [id]);
  }

  expire(token: string): void {
    this.expired.add(token);
  }
}

/** Keeps what the API would have sent through Realtime. */
export class FakeNotifier implements Notifier {
  readonly sent: { to: string; notice: UserNotice | MatchNotice }[] = [];

  async toUser(userId: string, notice: UserNotice): Promise<void> {
    this.sent.push({ to: userId, notice });
  }

  async toMatch(matchId: string, notice: MatchNotice): Promise<void> {
    this.sent.push({ to: matchId, notice });
  }
}

/** The little of Supabase that the migrations lean on: Auth's users and Realtime's rule hooks. */
const SUPABASE_STAND_IN = `
  create role anon;
  create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema realtime;
  create table realtime.messages (topic text not null, extension text not null);
  alter table realtime.messages enable row level security;
  create function realtime.topic() returns text language sql stable
    as $$ select current_setting('realtime.topic', true) $$;
  grant usage on schema auth, realtime to authenticated;
  grant select, insert on realtime.messages to authenticated;
`;

/** An in-process Postgres with the real migrations over the stand-in of Supabase. */
export async function createTestApp({ devRoutes = false } = {}) {
  const pg = new PGlite();
  await pg.exec(SUPABASE_STAND_IN);
  for (const file of readdirSync(MIGRATIONS).sort()) {
    await pg.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  }
  const db = drizzle(pg);
  const auth = new FakeAuth(pg);
  const notifier = new FakeNotifier();
  const clock = { now: Date.parse('2026-01-01T00:00:00Z') };
  const app = createApp(() => ({ db, auth, notifier, now: () => clock.now, devRoutes }));
  return { app, auth, db, pg, notifier, clock };
}
