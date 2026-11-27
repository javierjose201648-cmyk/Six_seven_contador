/** Reads the presence of the `lobby` channel (Plan 03). Pure. */
import { lobbyPresenceSchema } from './protocol.js';
import type { LobbyPresence } from './protocol.js';

/** Takes Supabase's `presenceState()` and drops whatever another client sent malformed. */
export function parsePresence(state: Record<string, readonly unknown[]>): LobbyPresence[] {
  return Object.values(state)
    .flat()
    .flatMap((entry) => {
      const parsed = lobbyPresenceSchema.safeParse(entry);
      return parsed.success ? [parsed.data] : [];
    });
}

export type PresenceStatus = LobbyPresence['status'];

/** Each online user once, with what their newest tab says it is doing. */
export function presenceByUser(entries: readonly LobbyPresence[]): Map<string, PresenceStatus> {
  const newest = new Map<string, LobbyPresence>();
  for (const entry of entries) {
    const known = newest.get(entry.userId);
    if (!known || entry.openedAt >= known.openedAt) newest.set(entry.userId, entry);
  }
  return new Map([...newest].map(([userId, entry]) => [userId, entry.status]));
}

/**
 * What I may know about somebody: only my friends (and myself) show whether they are online. Null for
 * anybody else.
 */
export function visiblePresence(
  online: ReadonlyMap<string, PresenceStatus>,
  userId: string,
  me: string,
  friendIds: ReadonlySet<string>,
): PresenceStatus | 'offline' | null {
  if (userId !== me && !friendIds.has(userId)) return null;
  return online.get(userId) ?? 'offline';
}

/** True when the same user has the game open in a newer tab: this one must stop. */
export function isReplaced(entries: readonly LobbyPresence[], me: LobbyPresence): boolean {
  return entries.some(
    (other) =>
      other.userId === me.userId &&
      other.tabId !== me.tabId &&
      (other.openedAt > me.openedAt ||
        // Same instant: any fixed order, so that exactly one of the two stays.
        (other.openedAt === me.openedAt && other.tabId > me.tabId)),
  );
}
