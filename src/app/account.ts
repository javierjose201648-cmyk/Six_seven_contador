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
    const { user } = await api.me();
    store.set({ status: 'ready', user });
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

export async function signOut(store: Store): Promise<void> {
  await logout();
  store.set({ status: 'ready', user: null });
}
