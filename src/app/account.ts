import { api, ClientError } from '../net/api';
import { hasSession, logout } from '../net/auth';
import type { Store } from './store';

/** Reads the saved session and, if there is one, the player's record. */
export async function loadAccount(store: Store): Promise<void> {
  try {
    if (!(await hasSession())) {
      store.set({ status: 'ready', user: null });
      return;
    }
    const { user, activeMatch } = await api.me();
    store.set({ status: 'ready', user, activeMatchId: activeMatch?.id ?? null });
  } catch (error) {
    console.error(error);
    // A rejected or orphaned session is useless: drop it. Anything else can be retried.
    if (error instanceof ClientError && ['unauthorized', 'not_found'].includes(error.code)) {
      await logout();
      store.set({ status: 'ready', user: null });
      return;
    }
    store.set({ status: 'error', user: null });
  }
}

/** Asks again for my record and my active match without leaving the screen. */
export async function refreshAccount(store: Store): Promise<void> {
  const id = store.get().user?.id;
  if (!id) return;
  try {
    const { user, activeMatch } = await api.me();
    if (store.get().user?.id !== id) return;
    store.set({ user, activeMatchId: activeMatch?.id ?? null });
  } catch (error) {
    console.warn(error);
    if (error instanceof ClientError && error.code === 'unauthorized') await signOut(store);
  }
}

/** Deletes the account for good and leaves this browser signed out. */
export async function deleteAccount(store: Store): Promise<void> {
  await api.deleteAccount();
  await signOut(store);
}

export async function signOut(store: Store): Promise<void> {
  await logout();
  store.set({ status: 'ready', user: null });
}
