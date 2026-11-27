import type {
  ApiErrorBody,
  DevMatchResponse,
  ErrorCode,
  FinalRequest,
  MatchDto,
  ScoreRequest,
  MeResponse,
  PublicProfileDto,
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

async function send<T>(path: string, init: RequestInit): Promise<T> {
  const headers = new Headers(init.headers);
  const session = await getSupabase()?.auth.getSession();
  const token = session?.data.session?.access_token;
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
  profile: (username: string) =>
    request<PublicProfileDto>(`/users/${encodeURIComponent(username)}`),
  match: (id: string) => request<MatchDto>(`/matches/${id}`),
  ready: (id: string) => request<MatchDto>(`/matches/${id}/ready`, { method: 'POST' }),
  score: (id: string, data: ScoreRequest) =>
    request<MatchDto>(`/matches/${id}/score`, { method: 'POST', body: JSON.stringify(data) }),
  final: (id: string, data: FinalRequest) =>
    request<MatchDto>(`/matches/${id}/final`, { method: 'POST', body: JSON.stringify(data) }),
  leave: (id: string) => request<MatchDto>(`/matches/${id}/leave`, { method: 'POST' }),
  /** Temporary: only where the development routes are on. */
  devMatch: (opponent: string) =>
    request<DevMatchResponse>('/dev/match', {
      method: 'POST',
      body: JSON.stringify({ opponent }),
    }),
};
