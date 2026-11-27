import type {
  AcceptInviteResponse,
  CreateInviteResponse,
  FriendRequestsResponse,
  FriendsResponse,
  InvitesResponse,
  RelationResponse,
  SearchResponse,
  ApiErrorBody,
  ErrorCode,
  FinalRequest,
  MatchDto,
  ScoreRequest,
  MeResponse,
  PublicProfileDto,
  QueueResponse,
  RegisterRequest,
  RegisterResponse,
} from '../../shared/protocol';
import { API_READ_RETRIES, API_TIMEOUT_MS } from '../config';
import { getSupabase } from './supabase';

/** `offline`: the request never got a usable answer. */
export type ClientErrorCode = ErrorCode | 'offline' | 'not_configured' | 'invalid_credentials';

export class ClientError extends Error {
  constructor(readonly code: ClientErrorCode) {
    super(code);
  }
}

/** Reads may be repeated; anything that changes something is sent once. */
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const retries = init.method && init.method !== 'GET' ? 0 : API_READ_RETRIES;
  for (let attempt = 0; ; attempt++) {
    try {
      return await send<T>(path, init);
    } catch (error) {
      const offline = error instanceof ClientError && error.code === 'offline';
      if (!offline || attempt >= retries) throw error;
    }
  }
}

/** Kept for the request that goes out while the tab closes: there is no time to ask for it then. */
let lastToken: string | undefined;

async function send<T>(path: string, init: RequestInit): Promise<T> {
  const headers = new Headers(init.headers);
  const session = await getSupabase()?.auth.getSession();
  const token = session?.data.session?.access_token;
  lastToken = token;
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body) headers.set('Content-Type', 'application/json');

  let response: Response;
  let body: unknown;
  try {
    const signal = AbortSignal.timeout(API_TIMEOUT_MS);
    response = await fetch(`/api${path}`, { ...init, headers, signal });
    body = await response.json();
  } catch {
    throw new ClientError('offline');
  }
  if (!response.ok) {
    throw new ClientError((body as Partial<ApiErrorBody>).error?.code ?? 'internal_error');
  }
  return body as T;
}

export const api = {
  register: (data: RegisterRequest) =>
    request<RegisterResponse>('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  me: () => request<MeResponse>('/me'),
  deleteAccount: () => request<unknown>('/me', { method: 'DELETE' }),
  profile: (username: string) =>
    request<PublicProfileDto>(`/users/${encodeURIComponent(username)}`),
  match: (id: string) => request<MatchDto>(`/matches/${id}`),
  ready: (id: string) => request<MatchDto>(`/matches/${id}/ready`, { method: 'POST' }),
  score: (id: string, data: ScoreRequest) =>
    request<MatchDto>(`/matches/${id}/score`, { method: 'POST', body: JSON.stringify(data) }),
  final: (id: string, data: FinalRequest) =>
    request<MatchDto>(`/matches/${id}/final`, { method: 'POST', body: JSON.stringify(data) }),
  leave: (id: string) => request<MatchDto>(`/matches/${id}/leave`, { method: 'POST' }),
  joinQueue: () => request<QueueResponse>('/queue/join', { method: 'POST' }),
  queueHeartbeat: () => request<QueueResponse>('/queue/heartbeat', { method: 'POST' }),
  leaveQueue: () => request<QueueResponse>('/queue/leave', { method: 'POST' }),
  searchUsers: (query: string) =>
    request<SearchResponse>(`/users/search?q=${encodeURIComponent(query)}`),
  friends: () => request<FriendsResponse>('/friends'),
  friendRequests: () => request<FriendRequestsResponse>('/friends/requests'),
  sendFriendRequest: (username: string) =>
    request<RelationResponse>('/friends/requests', {
      method: 'POST',
      body: JSON.stringify({ username }),
    }),
  answerFriendRequest: (id: string, answer: 'accept' | 'reject') =>
    request<RelationResponse>(`/friends/requests/${id}/${answer}`, { method: 'POST' }),
  cancelFriendRequest: (id: string) =>
    request<RelationResponse>(`/friends/requests/${id}`, { method: 'DELETE' }),
  removeFriend: (userId: string) =>
    request<RelationResponse>(`/friends/${userId}`, { method: 'DELETE' }),
  invites: () => request<InvitesResponse>('/invites'),
  invite: (toUserId: string) =>
    request<CreateInviteResponse>('/invites', {
      method: 'POST',
      body: JSON.stringify({ toUserId }),
    }),
  acceptInvite: (id: string) =>
    request<AcceptInviteResponse>(`/invites/${id}/accept`, { method: 'POST' }),
  declineInvite: (id: string) => request<unknown>(`/invites/${id}/decline`, { method: 'POST' }),
  cancelInvite: (id: string) => request<unknown>(`/invites/${id}`, { method: 'DELETE' }),
  /** For `pagehide`: sent at once and allowed to outlive the page. */
  leaveQueueOnClose(): void {
    if (!lastToken) return;
    void fetch('/api/queue/leave', {
      method: 'POST',
      headers: { Authorization: `Bearer ${lastToken}` },
      keepalive: true,
    }).catch(() => {});
  },
};
