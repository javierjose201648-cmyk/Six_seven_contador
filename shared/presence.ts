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

/** Phase 5: every signed-in user. Phase 8 keeps only my friends. */
export function onlineUserIds(entries: readonly LobbyPresence[]): Set<string> {
  return new Set(entries.map((entry) => entry.userId));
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
