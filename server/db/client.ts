import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import type { Db } from './types.js';

/** Connects through the Supabase transaction pooler (port 6543): no prepared statements. */
export function createDb(databaseUrl: string): Db {
  const sql = postgres(databaseUrl, { prepare: false, max: 1 });
  return drizzle(sql);
}
