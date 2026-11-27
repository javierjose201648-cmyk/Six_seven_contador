import { eq } from 'drizzle-orm';
import { usernameLower } from '../../shared/username.js';
import { profiles } from './schema.js';
import type { Profile } from './schema.js';
import type { Db } from './types.js';

export async function findProfileById(db: Db, id: string): Promise<Profile | null> {
  const rows = await db.select().from(profiles).where(eq(profiles.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function findProfileByUsername(db: Db, username: string): Promise<Profile | null> {
  const rows = await db
    .select()
    .from(profiles)
    .where(eq(profiles.usernameLower, usernameLower(username)))
    .limit(1);
  return rows[0] ?? null;
}

/** Returns null when the username is already taken (unique violation on username_lower). */
export async function insertProfile(
  db: Db,
  input: { id: string; username: string },
): Promise<Profile | null> {
  const rows = await db
    .insert(profiles)
    .values({ id: input.id, username: input.username, usernameLower: usernameLower(input.username) })
    .onConflictDoNothing()
    .returning();
  return rows[0] ?? null;
}
