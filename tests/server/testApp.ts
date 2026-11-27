import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { createApp } from '../../server/app';
import type { AuthProvider, CreateUserResult } from '../../server/auth/provider';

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

/** An in-process Postgres with the real migrations, plus the minimum of Supabase's auth schema. */
export async function createTestApp() {
  const pg = new PGlite();
  await pg.exec('create schema auth; create table auth.users (id uuid primary key);');
  for (const file of readdirSync(MIGRATIONS).sort()) {
    await pg.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  }
  const db = drizzle(pg);
  const auth = new FakeAuth(pg);
  const app = createApp(() => ({ db, auth }));
  return { app, auth, db, pg };
}
