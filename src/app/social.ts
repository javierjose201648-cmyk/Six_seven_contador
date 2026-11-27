/**
 * My friends and my battle invitations: keeps them in the store, loading them after signing in or
 * reconnecting and following the live notices. Notices are only hints: the API is the truth.
 */
import type {
  AcceptInviteResponse,
  CreateInviteResponse,
  FriendRequestsResponse,
  FriendsResponse,
  InviteDto,
  InvitesResponse,
  RelationResponse,
  UserNotice,
} from '../../shared/protocol';
import { INVITE_POLL_MS, INVITE_TICK_MS } from '../config';
import { ClientError } from '../net/api';
import { socialText } from '../ui/friendsText';
import { errorText } from '../ui/strings';
import type { Notices } from './notices';
import type { Store } from './store';

export interface SocialApi {
  friends(): Promise<FriendsResponse>;
  friendRequests(): Promise<FriendRequestsResponse>;
  sendFriendRequest(username: string): Promise<RelationResponse>;
  answerFriendRequest(id: string, answer: 'accept' | 'reject'): Promise<RelationResponse>;
  cancelFriendRequest(id: string): Promise<RelationResponse>;
  removeFriend(userId: string): Promise<RelationResponse>;
  invites(): Promise<InvitesResponse>;
  invite(userId: string): Promise<CreateInviteResponse>;
  acceptInvite(id: string): Promise<AcceptInviteResponse>;
  declineInvite(id: string): Promise<unknown>;
  cancelInvite(id: string): Promise<unknown>;
}

export interface SocialOptions {
  store: Store;
  notices: Notices;
  api: SocialApi;
  /** A short message over the screen. */
  toast(text: string): void;
  /** Server clock. */
  now(): number;
  /** Asks again for my record and my active match. */
  refreshAccount(): Promise<void>;
}

export const NO_REQUESTS: FriendRequestsResponse = { incoming: [], outgoing: [] };
export const NO_INVITES: InvitesResponse = { incoming: [], outgoing: null };

export function createSocial(options: SocialOptions) {
  const { store, notices, api, toast, now, refreshAccount } = options;
  let userId: string | null = null;
  let synced = store.get().syncCount;
  let timer: ReturnType<typeof setInterval> | undefined;
  let polledAt = 0;
  /** Grow with every change or request, so that a late answer never undoes something newer. */
  let friendsVersion = 0;
  let invitesVersion = 0;

  const setInvites = (invites: InvitesResponse): void => {
    invitesVersion++;
    store.set({ invites });
  };

  /** Takes an invitation off the screen. The message is said only once, by whoever gets here first. */
  const dropInvite = (id: string, message?: string): void => {
    const { incoming, outgoing } = store.get().invites;
    const mine = outgoing?.id === id;
    if (!mine && !incoming.some((invite) => invite.id === id)) return;
    setInvites({
      incoming: incoming.filter((invite) => invite.id !== id),
      outgoing: mine ? null : outgoing,
    });
    if (message) toast(message);
  };

  const loadFriends = async (): Promise<void> => {
    const user = userId;
    if (!user) return;
    const version = ++friendsVersion;
    try {
      const [{ friends }, requests] = await Promise.all([api.friends(), api.friendRequests()]);
      if (user === userId && version === friendsVersion) store.set({ friends, requests });
    } catch (error) {
      console.warn(error);
    }
  };

  /** My invitation is gone from the server and no notice said why. */
  const lostOutgoing = async (invite: InviteDto): Promise<void> => {
    await refreshAccount();
    // Accepted: the battle takes over. Otherwise they said no.
    if (!store.get().activeMatchId) toast(socialText.declined(invite.to.username));
  };

  const loadInvites = async (): Promise<void> => {
    const user = userId;
    if (!user) return;
    const version = invitesVersion;
    try {
      const answer = await api.invites();
      if (user !== userId || version !== invitesVersion) return;
      // The estimate of the server clock may be a little ahead: what ran out here stays out.
      const alive = (invite: InviteDto) => now() < invite.expiresAt;
      const next = {
        incoming: answer.incoming.filter(alive),
        outgoing: answer.outgoing && alive(answer.outgoing) ? answer.outgoing : null,
      };
      const before = store.get().invites.outgoing;
      setInvites(next);
      if (!before || next.outgoing?.id === before.id) return;
      if (now() >= before.expiresAt) toast(socialText.sentExpired(before.to.username));
      else await lostOutgoing(before);
    } catch (error) {
      console.warn(error);
    }
  };

  const tick = (): void => {
    const { incoming, outgoing } = store.get().invites;
    const t = now();
    for (const invite of incoming) {
      if (t >= invite.expiresAt) {
        dropInvite(invite.id, socialText.receivedExpired(invite.from.username));
      }
    }
    if (!outgoing) return;
    if (t >= outgoing.expiresAt) {
      dropInvite(outgoing.id, socialText.sentExpired(outgoing.to.username));
      // The server writes it down and tells the other one.
      void loadInvites();
    } else if (t - polledAt >= INVITE_POLL_MS) {
      // In case the answer's notice got lost.
      polledAt = t;
      void loadInvites();
    }
  };

  const onNotice = (notice: UserNotice): void => {
    switch (notice.type) {
      case 'friend.requestReceived':
        toast(socialText.requestReceived(notice.request.user.username));
        void loadFriends();
        return;
      case 'friend.requestAccepted':
        toast(socialText.requestAccepted(notice.friend.username));
        void loadFriends();
        return;
      case 'friend.removed':
        void loadFriends();
        return;
      case 'battle.inviteReceived': {
        const { incoming, outgoing } = store.get().invites;
        const others = incoming.filter((invite) => invite.id !== notice.invite.id);
        setInvites({ incoming: [notice.invite, ...others], outgoing });
        return;
      }
      case 'battle.inviteCancelled':
        dropInvite(notice.invite.id);
        return;
      case 'battle.inviteDeclined':
        dropInvite(notice.invite.id, socialText.declined(notice.invite.to.username));
        return;
      case 'battle.inviteExpired': {
        const { from, to, id } = notice.invite;
        const message =
          from.id === userId
            ? socialText.sentExpired(to.username)
            : socialText.receivedExpired(from.username);
        dropInvite(id, message);
      }
    }
  };

  const onStore = (): void => {
    const { user, syncCount, activeMatchId, invites } = store.get();
    const id = user?.id ?? null;
    if (id !== userId) {
      userId = id;
      synced = syncCount;
      friendsVersion++;
      invitesVersion++;
      clearInterval(timer);
      store.set({ friends: [], requests: NO_REQUESTS, invites: NO_INVITES });
      if (!id) return;
      timer = setInterval(tick, INVITE_TICK_MS);
      void loadFriends();
      void loadInvites();
      return;
    }
    // Entering a match cancels every invitation.
    if (activeMatchId && (invites.outgoing || invites.incoming.length > 0)) {
      setInvites(NO_INVITES);
    }
    if (syncCount !== synced) {
      synced = syncCount;
      void loadFriends();
      void loadInvites();
    }
  };

  notices.subscribe(onNotice);
  store.subscribe(onStore);
  onStore();

  /** Applies one change to a friendship and reads the lists again, whatever happened. */
  const change = async (request: Promise<unknown>): Promise<void> => {
    try {
      await request;
    } finally {
      await loadFriends();
    }
  };

  return {
    reload: loadFriends,
    sendRequest: (username: string) => change(api.sendFriendRequest(username)),
    acceptRequest: (id: string) => change(api.answerFriendRequest(id, 'accept')),
    rejectRequest: (id: string) => change(api.answerFriendRequest(id, 'reject')),
    cancelRequest: (id: string) => change(api.cancelFriendRequest(id)),
    removeFriend: (id: string) => change(api.removeFriend(id)),

    async challenge(opponentId: string): Promise<void> {
      const response = await api.invite(opponentId);
      if ('matched' in response) {
        store.set({ activeMatchId: response.matched.id });
        return;
      }
      polledAt = now();
      setInvites({ incoming: store.get().invites.incoming, outgoing: response.invite });
    },

    async accept(inviteId: string): Promise<void> {
      try {
        const { matched } = await api.acceptInvite(inviteId);
        store.set({ activeMatchId: matched.id });
      } catch (error) {
        const over = ['invite_gone', 'match_busy'];
        if (error instanceof ClientError && over.includes(error.code)) dropInvite(inviteId);
        throw error;
      }
    },

    async decline(inviteId: string): Promise<void> {
      dropInvite(inviteId);
      await api.declineInvite(inviteId);
    },

    async cancelInvite(): Promise<void> {
      const { outgoing } = store.get().invites;
      if (!outgoing) return;
      dropInvite(outgoing.id);
      try {
        await api.cancelInvite(outgoing.id);
      } catch (error) {
        // They accepted just before: there is a battle to play.
        await refreshAccount();
        if (!store.get().activeMatchId) throw error;
      }
    },

    /** For buttons: what goes wrong is said on screen. */
    report(action: Promise<unknown>): void {
      action.catch((error: unknown) => {
        console.warn(error);
        toast(errorText(error instanceof ClientError ? error.code : 'internal_error'));
      });
    },
  };
}

export type Social = ReturnType<typeof createSocial>;
