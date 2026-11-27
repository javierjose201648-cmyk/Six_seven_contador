import type { PresenceStatus } from '../../shared/presence';
import type {
  FriendDto,
  FriendRequestsResponse,
  InvitesResponse,
  UserDto,
} from '../../shared/protocol';
import type { RealtimeState } from './connection';

export interface AppState {
  /** loading: still asking. error: there is a session but the API did not answer. */
  status: 'loading' | 'ready' | 'error';
  user: UserDto | null;
  browserOnline: boolean;
  realtime: RealtimeState;
  /** Users with the game open right now, and what each is doing. */
  onlineUsers: ReadonlyMap<string, PresenceStatus>;
  friends: readonly FriendDto[];
  /** Pending friend requests. */
  requests: FriendRequestsResponse;
  /** Pending battle invitations. */
  invites: InvitesResponse;
  /** Waiting in the random queue. */
  inQueue: boolean;
  /** Grows after catching up from a lost connection: screens reload what they show. */
  syncCount: number;
  /** The unfinished match I am in: the router takes me to it. */
  activeMatchId: string | null;
  /** The camera passed its check during this visit. */
  cameraChecked: boolean;
}

export const initialState = (browserOnline: boolean): AppState => ({
  status: 'loading',
  user: null,
  browserOnline,
  realtime: 'off',
  onlineUsers: new Map(),
  friends: [],
  requests: { incoming: [], outgoing: [] },
  invites: { incoming: [], outgoing: null },
  inQueue: false,
  syncCount: 0,
  activeMatchId: null,
  cameraChecked: false,
});

type Listener = (state: AppState) => void;

export function createStore(initial: AppState) {
  let state = initial;
  const listeners = new Set<Listener>();
  return {
    get: () => state,
    set(changes: Partial<AppState>): void {
      state = { ...state, ...changes };
      // A copy: a listener may subscribe or unsubscribe while being told.
      for (const listener of [...listeners]) listener(state);
    },
    subscribe(listener: Listener): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type Store = ReturnType<typeof createStore>;
