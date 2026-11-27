/** Deleting an account (Plan 08 §6): Auth's user goes, and the database cascades the rest. */
import type { AuthProvider } from '../auth/provider.js';
import { friendIds, pendingRequests } from '../db/friendsRepo.js';
import { describeInvites, pendingOf } from '../db/invitesRepo.js';
import type { Db } from '../db/types.js';
import type { Notifier } from '../realtime/notify.js';
import type { MatchService } from './matchService.js';

export type DeleteAccountResult = { ok: true } | { error: 'match_busy' | 'internal_error' };

export function createAccountService(deps: {
  db: Db;
  auth: AuthProvider;
  notifier: Notifier;
  matches: MatchService;
}) {
  const { db, auth, notifier, matches } = deps;

  async function remove(userId: string): Promise<DeleteAccountResult> {
    // Applies its deadlines first: a match that is already over does not block.
    if (await matches.activeMatchId(userId)) return { error: 'match_busy' };

    // Read before deleting: afterwards nobody knows whom to tell.
    const requests = await pendingRequests(db, userId);
    const others = new Set([
      ...(await friendIds(db, userId)),
      ...[...requests.incoming, ...requests.outgoing].map((request) => request.user.id),
    ]);
    const invites = await describeInvites(db, await pendingOf(db, userId));

    if (!(await auth.deleteUser(userId))) return { error: 'internal_error' };

    await Promise.all([
      // Makes their lists be read again.
      ...[...others].map((id) => notifier.toUser(id, { type: 'friend.removed', userId })),
      ...invites.map((invite) =>
        notifier.toUser(invite.from.id === userId ? invite.to.id : invite.from.id, {
          type: 'battle.inviteCancelled',
          invite,
        }),
      ),
    ]);
    return { ok: true };
  }

  return { remove };
}

export type AccountService = ReturnType<typeof createAccountService>;
