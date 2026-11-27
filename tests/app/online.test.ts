/** The connection of the signed-in user, with the network replaced by doubles. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNotices } from '../../src/app/notices';
import { startOnline } from '../../src/app/online';
import { createStore, initialState } from '../../src/app/store';
import type { LobbyPresence } from '../../shared/protocol';
import type { RealtimeHandlers } from '../../src/net/realtime';

const net = vi.hoisted(() => ({
  opened: [] as {
    me: LobbyPresence;
    handlers: RealtimeHandlers;
    closed: boolean;
    statuses: string[];
  }[],
  refresh: vi.fn(async () => {}),
}));

vi.mock('../../src/net/supabase', () => ({ getSupabase: () => ({}) }));
vi.mock('../../src/net/clock', () => ({ syncClock: async () => {}, serverNow: () => 1000 }));
vi.mock('../../src/app/account', () => ({ loadAccount: vi.fn(), refreshAccount: net.refresh }));
vi.mock('../../src/net/realtime', () => ({
  connectRealtime: async (_client: unknown, me: LobbyPresence, handlers: RealtimeHandlers) => {
    const connection = { me, handlers, closed: false, statuses: [] as string[] };
    net.opened.push(connection);
    return {
      setStatus: (status: string) => void connection.statuses.push(status),
      close: async () => void (connection.closed = true),
    };
  },
}));

const USER = { id: '11111111-1111-4111-8111-111111111111', username: 'Pepe_67' };
const user = { ...USER, wins: 0, losses: 0, draws: 0 };
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

let browser: EventTarget;

beforeEach(() => {
  net.opened.length = 0;
  net.refresh.mockClear();
  browser = new EventTarget();
  vi.stubGlobal('window', browser);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function signedIn() {
  const store = createStore(initialState(true));
  startOnline(store);
  store.set({ status: 'ready', user });
  await settle();
  const first = net.opened[0]!;
  first.handlers.onStatus(true);
  return { store, first };
}

describe('startOnline', () => {
  it('connects after signing in and disconnects after signing out', async () => {
    const { store, first } = await signedIn();
    expect(store.get().realtime).toBe('connected');
    first.handlers.onPresence([first.me]);
    expect(store.get().onlineUsers.has(user.id)).toBe(true);
    expect(net.refresh).not.toHaveBeenCalled();

    store.set({ user: null });
    await settle();
    expect(first.closed).toBe(true);
    expect(store.get().realtime).toBe('off');
    expect(store.get().onlineUsers.size).toBe(0);
  });

  it('after losing the network, reconnects as the same tab and asks the API again', async () => {
    const { store, first } = await signedIn();
    browser.dispatchEvent(new Event('offline'));
    expect(store.get()).toMatchObject({ browserOnline: false, realtime: 'lost' });

    browser.dispatchEvent(new Event('online'));
    await settle();
    const second = net.opened[1]!;
    expect(first.closed).toBe(true);
    expect(second.me).toEqual(first.me);
    expect(net.refresh).toHaveBeenCalledTimes(1);
    expect(store.get().syncCount).toBe(1);

    second.handlers.onStatus(true);
    await settle();
    expect(store.get().realtime).toBe('connected');
    expect(net.refresh).toHaveBeenCalledTimes(2);
  });

  it('catches up when the channels drop and come back by themselves', async () => {
    const { store, first } = await signedIn();
    first.handlers.onStatus(false);
    expect(store.get().realtime).toBe('lost');
    first.handlers.onStatus(true);
    await settle();
    expect(store.get().realtime).toBe('connected');
    expect(net.refresh).toHaveBeenCalledTimes(1);
  });

  it('ignores a connection that was already closed', async () => {
    const { store, first } = await signedIn();
    store.set({ user: null });
    first.handlers.onStatus(true);
    first.handlers.onPresence([first.me]);
    expect(store.get().realtime).toBe('off');
    expect(store.get().onlineUsers.size).toBe(0);
  });

  it('goes to a found match and hands the notice on', async () => {
    const heard: string[] = [];
    const notices = createNotices();
    notices.subscribe((notice) => heard.push(notice.type));
    const store = createStore(initialState(true));
    startOnline(store, notices);
    store.set({ status: 'ready', user });
    await settle();
    const matchId = '22222222-2222-4222-8222-222222222222';
    net.opened[0]!.handlers.onNotice({
      type: 'match.found',
      matchId,
      mode: 'random',
      opponent: { username: 'Otro', wins: 0 },
      readyDeadline: 0,
    });
    expect(store.get().activeMatchId).toBe(matchId);
    expect(heard).toEqual(['match.found']);

    store.set({ user: null });
    expect(store.get().activeMatchId).toBeNull();
  });

  it('announces what I am doing', async () => {
    const { store, first } = await signedIn();
    first.statuses.length = 0;
    store.set({ inQueue: true });
    store.set({ activeMatchId: '22222222-2222-4222-8222-222222222222' });
    store.set({ inQueue: false });
    store.set({ activeMatchId: null });
    expect(first.statuses).toEqual(['queue', 'match', 'idle']);
  });

  it('stops for good when a newer tab of the same user appears', async () => {
    const { store, first } = await signedIn();
    first.handlers.onPresence([first.me, { ...first.me, tabId: 'newer', openedAt: 2000 }]);
    await settle();
    expect(store.get().realtime).toBe('replaced');
    expect(first.closed).toBe(true);

    browser.dispatchEvent(new Event('online'));
    await settle();
    expect(net.opened).toHaveLength(1);
    expect(store.get().realtime).toBe('replaced');
  });
});
