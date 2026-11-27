/** Friends and invitations on the client, with the API replaced by doubles. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNotices } from '../../src/app/notices';
import { createSocial } from '../../src/app/social';
import type { SocialApi } from '../../src/app/social';
import { createStore, initialState } from '../../src/app/store';
import { INVITE_POLL_MS, INVITE_TICK_MS, INVITE_TTL_MS } from '../../src/config';
import { ClientError } from '../../src/net/api';
import type { InviteDto, InvitesResponse } from '../../shared/protocol';

const ANA = { id: '11111111-1111-4111-8111-111111111111', username: 'Ana' };
const BETO = { id: '22222222-2222-4222-8222-222222222222', username: 'Beto' };
const user = { ...ANA, wins: 0, losses: 0, draws: 0 };
const MATCH = '33333333-3333-4333-8333-333333333333';

const sentInvite = (): InviteDto => ({
  id: 'sent',
  from: ANA,
  to: BETO,
  expiresAt: Date.now() + INVITE_TTL_MS,
});
const receivedInvite = (id = 'received'): InviteDto => ({
  id,
  from: BETO,
  to: ANA,
  expiresAt: Date.now() + INVITE_TTL_MS,
});

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

async function start() {
  const server: InvitesResponse = { incoming: [], outgoing: null };
  const said: string[] = [];
  const api = {
    friends: vi.fn(async () => ({ friends: [{ ...BETO, wins: 2 }] })),
    friendRequests: vi.fn(async () => ({ incoming: [], outgoing: [] })),
    invites: vi.fn(async () => ({ ...server })),
    invite: vi.fn(async () => {
      server.outgoing = sentInvite();
      return { invite: server.outgoing };
    }),
    acceptInvite: vi.fn(async () => ({ matched: { id: MATCH } })),
    declineInvite: vi.fn(async () => ({})),
    cancelInvite: vi.fn(async () => ({})),
  };
  const store = createStore(initialState(true));
  const notices = createNotices();
  let activeAfterRefresh: string | null = null;
  const social = createSocial({
    store,
    notices,
    api: api as unknown as SocialApi,
    toast: (text) => said.push(text),
    now: () => Date.now(),
    refreshAccount: async () => store.set({ activeMatchId: activeAfterRefresh }),
  });
  store.set({ status: 'ready', user });
  await flush();
  return {
    api,
    store,
    notices,
    social,
    server,
    said,
    matchOnRefresh: () => (activeAfterRefresh = MATCH),
  };
}

describe('createSocial', () => {
  it('loads after signing in and empties after signing out', async () => {
    const { store } = await start();
    expect(store.get().friends.map((f) => f.username)).toEqual(['Beto']);
    store.set({ user: null });
    expect(store.get().friends).toEqual([]);
  });

  it('loads again after a lost connection', async () => {
    const { store, api } = await start();
    store.set({ syncCount: 1 });
    await flush();
    expect(api.friends).toHaveBeenCalledTimes(2);
    expect(api.invites).toHaveBeenCalledTimes(2);
  });

  it('shows received invitations, newest first, and expires them', async () => {
    const { store, notices, said } = await start();
    notices.emit({ type: 'battle.inviteReceived', invite: receivedInvite('old') });
    notices.emit({ type: 'battle.inviteReceived', invite: receivedInvite('new') });
    expect(store.get().invites.incoming.map((i) => i.id)).toEqual(['new', 'old']);
    await vi.advanceTimersByTimeAsync(INVITE_TTL_MS + INVITE_TICK_MS);
    expect(store.get().invites.incoming).toEqual([]);
    expect(said).toEqual(['El reto de Beto caducó', 'El reto de Beto caducó']);
  });

  it('tells the sender when it expires, once, and lets the server know', async () => {
    const { store, social, api, said, notices } = await start();
    await social.challenge(BETO.id);
    const sent = store.get().invites.outgoing!;
    await vi.advanceTimersByTimeAsync(INVITE_TTL_MS + INVITE_TICK_MS);
    expect(store.get().invites.outgoing).toBeNull();
    notices.emit({ type: 'battle.inviteExpired', invite: sent });
    expect(said).toEqual(['El reto a Beto caducó']);
    expect(api.invites.mock.calls.length).toBeGreaterThan(1);
  });

  it('tells the sender when it is declined', async () => {
    const { store, social, notices, said } = await start();
    await social.challenge(BETO.id);
    notices.emit({ type: 'battle.inviteDeclined', invite: store.get().invites.outgoing! });
    expect(store.get().invites.outgoing).toBeNull();
    expect(said).toEqual(['Beto no aceptó la batalla']);
  });

  it('finds the match by asking when the notice is lost', async () => {
    const { store, social, server, said, matchOnRefresh } = await start();
    await social.challenge(BETO.id);
    server.outgoing = null;
    matchOnRefresh();
    await vi.advanceTimersByTimeAsync(INVITE_POLL_MS + INVITE_TICK_MS);
    expect(store.get().activeMatchId).toBe(MATCH);
    expect(said).toEqual([]);
  });

  it('goes to the match on accepting, and drops the other invitations', async () => {
    const { store, social, notices } = await start();
    notices.emit({ type: 'battle.inviteReceived', invite: receivedInvite('a') });
    notices.emit({ type: 'battle.inviteReceived', invite: receivedInvite('b') });
    await social.accept('a');
    expect(store.get().activeMatchId).toBe(MATCH);
    expect(store.get().invites).toEqual({ incoming: [], outgoing: null });
  });

  it('removes an invitation that is no longer there', async () => {
    const { store, social, api, notices } = await start();
    notices.emit({ type: 'battle.inviteReceived', invite: receivedInvite() });
    api.acceptInvite.mockRejectedValueOnce(new ClientError('invite_gone'));
    await expect(social.accept('received')).rejects.toThrow('invite_gone');
    expect(store.get().invites.incoming).toEqual([]);
  });

  it('does not bring back a declined invitation with a late answer', async () => {
    const { store, social, api, server, notices } = await start();
    const invite = receivedInvite();
    notices.emit({ type: 'battle.inviteReceived', invite });
    server.incoming = [invite];
    let answer!: (response: InvitesResponse) => void;
    api.invites.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    store.set({ syncCount: 1 });
    await social.decline(invite.id);
    answer({ incoming: [invite], outgoing: null });
    await flush();
    expect(store.get().invites.incoming).toEqual([]);
  });
});
