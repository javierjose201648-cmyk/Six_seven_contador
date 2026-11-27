/**
 * Keeps the live connection of the signed-in user: joins the channels, keeps the clock in sync and,
 * after losing the connection, asks the API again for whatever may have been missed.
 */
import { isReplaced, presenceByUser } from '../../shared/presence';
import type { PresenceStatus } from '../../shared/presence';
import type { LobbyPresence } from '../../shared/protocol';
import { serverNow, syncClock } from '../net/clock';
import { connectRealtime } from '../net/realtime';
import type { RealtimeConnection } from '../net/realtime';
import { getSupabase } from '../net/supabase';
import { loadAccount, refreshAccount } from './account';
import type { Notices } from './notices';
import type { AppState, Store } from './store';

const NOBODY: ReadonlyMap<string, PresenceStatus> = new Map();

/** What this tab tells the others it is doing. */
const statusOf = ({ activeMatchId, inQueue }: AppState): PresenceStatus =>
  activeMatchId ? 'match' : inQueue ? 'queue' : 'idle';

export function startOnline(store: Store, notices?: Notices): void {
  /** Who this tab announces; null when signed out or replaced by a newer tab. */
  let me: LobbyPresence | null = null;
  let userId: string | null = null;
  let connection: RealtimeConnection | null = null;
  let missed = false;
  /** Grows with every open or close, so that late callbacks of an old connection are ignored. */
  let generation = 0;
  /** Opening and closing happen one at a time. */
  let queue: Promise<void> = Promise.resolve();

  const run = (task: () => Promise<void>): void => {
    queue = queue.then(task).catch((error: unknown) => console.error(error));
  };

  const close = async (): Promise<void> => {
    const old = connection;
    connection = null;
    await old?.close();
  };

  const drop = (): void => {
    missed = true;
    store.set({ realtime: 'lost', onlineUsers: NOBODY });
  };

  /** Plan 03: notices are only hints; the truth is asked again to the API. */
  const resync = (): void => {
    void syncClock().catch((error: unknown) => console.warn(error));
    void refreshAccount(store).then(() => store.set({ syncCount: store.get().syncCount + 1 }));
  };

  const open = (): void => {
    const current = ++generation;
    run(async () => {
      await close();
      const client = getSupabase();
      if (current !== generation || !me || !client) return;
      const mine = me;
      const opened = await connectRealtime(client, mine, {
        onStatus(connected) {
          if (current !== generation) return;
          if (!connected) {
            if (store.get().realtime !== 'lost') drop();
            return;
          }
          if (missed) resync();
          missed = false;
          store.set({ realtime: 'connected' });
        },
        onPresence(entries) {
          if (current !== generation) return;
          if (!isReplaced(entries, mine)) {
            store.set({ onlineUsers: presenceByUser(entries) });
            return;
          }
          generation++;
          me = null;
          store.set({ realtime: 'replaced', onlineUsers: NOBODY });
          run(close);
        },
        onNotice(notice) {
          if (current !== generation) return;
          if (notice.type === 'match.found') store.set({ activeMatchId: notice.matchId });
          notices?.emit(notice);
        },
      });
      connection = opened;
      // It may have changed while joining.
      opened.setStatus(mine.status);
    });
  };

  const signedIn = async (id: string): Promise<void> => {
    await syncClock().catch((error: unknown) => console.warn(error));
    if (userId !== id) return;
    const status = statusOf(store.get());
    me = { userId: id, status, tabId: crypto.randomUUID(), openedAt: serverNow() };
    open();
  };

  const onUserChange = (): void => {
    const id = store.get().user?.id ?? null;
    if (id === userId) return;
    userId = id;
    me = null;
    missed = false;
    generation++;
    run(close);
    store.set({ realtime: id ? 'connecting' : 'off', onlineUsers: NOBODY });
    // A match belongs to the account that just left.
    if (!id) store.set({ activeMatchId: null, cameraChecked: false });
    if (id) void signedIn(id);
  };

  window.addEventListener('offline', () => {
    store.set({ browserOnline: false });
    if (me) drop();
  });
  window.addEventListener('online', () => {
    store.set({ browserOnline: true });
    if (store.get().status === 'error') {
      store.set({ status: 'loading' });
      void loadAccount(store);
      return;
    }
    if (!me) return;
    drop();
    resync();
    // A new socket right away, instead of waiting for the heartbeat to notice the old one died.
    open();
  });

  const onStatusChange = (): void => {
    if (!me) return;
    const status = statusOf(store.get());
    if (status === me.status) return;
    me.status = status;
    connection?.setStatus(status);
  };

  store.subscribe(onUserChange);
  store.subscribe(onStatusChange);
  onUserChange();
}
