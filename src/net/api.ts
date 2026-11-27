import type {
  ApiErrorBody,
  ErrorCode,
  MeResponse,
  PublicProfileDto,
  RegisterRequest,
  RegisterResponse,
} from '../../shared/protocol';
import { getSupabase } from './supabase';

/** `offline`: the request never got a usable answer. */
export type ClientErrorCode = ErrorCode | 'offline' | 'not_configured' | 'invalid_credentials';

export class ClientError extends Error {
  constructor(readonly code: ClientErrorCode) {
    super(code);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const session = await getSupabase()?.auth.getSession();
  const token = session?.data.session?.access_token;
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body) headers.set('Content-Type', 'application/json');

  let response: Response;
  let body: unknown;
  try {
    response = await fetch(`/api${path}`, { ...init, headers });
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
};
