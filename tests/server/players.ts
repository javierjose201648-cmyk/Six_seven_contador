/** Registered players of a test app, with their requests already signed. */
import type { QueueResponse } from '../../shared/protocol';
import type { createTestApp } from './testApp';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;

export interface Player {
  id: string;
  get(path: string): Promise<Response>;
  post(path: string, body?: unknown): Promise<Response>;
  delete(path: string): Promise<Response>;
}

export async function player(t: TestApp, username: string): Promise<Player> {
  const response = await t.app.request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password: 'secreto123' }),
  });
  const { user } = (await response.json()) as { user: { id: string } };
  const headers = { Authorization: `Bearer token-${user.id}`, 'Content-Type': 'application/json' };
  return {
    id: user.id,
    get: async (path) => t.app.request(path, { headers }),
    delete: async (path) => t.app.request(path, { method: 'DELETE', headers }),
    post: async (path, body) =>
      t.app.request(path, {
        method: 'POST',
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
  };
}

export async function queue(who: Player, action: 'join' | 'heartbeat' | 'leave') {
  const response = await who.post(`/api/queue/${action}`);
  if (response.status !== 200) throw new Error(`queue ${action}: ${response.status}`);
  return (await response.json()) as QueueResponse;
}

export function matchIdOf(response: QueueResponse): string {
  if (!('matched' in response)) throw new Error('no match');
  return response.matched.id;
}
