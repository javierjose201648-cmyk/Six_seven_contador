import type { UserDto } from '../../shared/protocol';

/** loading: still asking. error: there is a session but the API did not answer. */
export interface AppState {
  status: 'loading' | 'ready' | 'error';
  user: UserDto | null;
}

type Listener = (state: AppState) => void;

export function createStore(initial: AppState) {
  let state = initial;
  const listeners = new Set<Listener>();
  return {
    get: () => state,
    set(next: AppState): void {
      state = next;
      for (const listener of listeners) listener(state);
    },
    subscribe(listener: Listener): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type Store = ReturnType<typeof createStore>;
