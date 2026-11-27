import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app';
import { createTestApp } from './testApp';

let t: Awaited<ReturnType<typeof createTestApp>>;
beforeEach(async () => {
  t = await createTestApp();
});
afterEach(async () => {
  await t.pg.close();
});

const register = (username: string, password = 'secreto123') =>
  t.app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });

const get = (path: string, token?: string) =>
  t.app.request(path, token ? { headers: { Authorization: `Bearer ${token}` } } : {});

const code = async (response: Response) =>
  ((await response.json()) as { error: { code: string } }).error.code;

async function registerAndToken(username: string): Promise<string> {
  const response = await register(username);
  const { user } = (await response.json()) as { user: { id: string } };
  return `token-${user.id}`;
}

describe('GET /api/health', () => {
  it('answers without touching any dependency', async () => {
    const app = createApp(() => {
      throw new Error('no environment');
    });
    const response = await app.request('/api/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });
});

describe('GET /api/time', () => {
  it('answers the server clock without any dependency and is never cached', async () => {
    const app = createApp(() => {
      throw new Error('no environment');
    });
    const before = Date.now();
    const response = await app.request('/api/time');
    const { serverTime } = (await response.json()) as { serverTime: number };
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(serverTime).toBeGreaterThanOrEqual(before);
    expect(serverTime).toBeLessThanOrEqual(Date.now());
  });
});

describe('POST /api/auth/register', () => {
  it('creates a user with an empty record', async () => {
    const response = await register('Pepe_67');
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      user: { username: 'Pepe_67', wins: 0, losses: 0, draws: 0 },
    });
  });

  it('treats the name as taken whatever the case', async () => {
    await register('Pepe_67');
    const response = await register('pepe_67');
    expect(response.status).toBe(409);
    expect(await code(response)).toBe('username_taken');
    expect(t.auth.users.size).toBe(1);
  });

  it('lets only one of two simultaneous registrations win', async () => {
    const responses = await Promise.all([register('Pepe_67'), register('PEPE_67')]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(t.auth.users.size).toBe(1);
  });

  it('rejects bad names and short passwords', async () => {
    expect(await code(await register('no válido'))).toBe('invalid_username');
    expect(await code(await register('Pepe_67', '123'))).toBe('weak_password');
    expect(t.auth.users.size).toBe(0);
  });

  it('rejects a body that is not the expected JSON', async () => {
    const response = await t.app.request('/api/auth/register', { method: 'POST', body: 'x' });
    expect(response.status).toBe(400);
    expect(await code(response)).toBe('invalid_request');
  });

  it('undoes the account if the profile cannot be saved', async () => {
    await t.pg.exec('alter table public.profiles add constraint broken check (wins > 0)');
    const response = await register('Pepe_67');
    expect(response.status).toBe(500);
    expect(t.auth.users.size).toBe(0);
  });
});

describe('GET /api/me', () => {
  it('returns my user', async () => {
    const token = await registerAndToken('Pepe_67');
    const response = await get('/api/me', token);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      user: { username: 'Pepe_67' },
      activeMatch: null,
      devTools: false,
    });
  });

  it('needs a valid, unexpired token', async () => {
    const token = await registerAndToken('Pepe_67');
    expect((await get('/api/me')).status).toBe(401);
    expect((await get('/api/me', 'token-nobody')).status).toBe(401);
    t.auth.expire(token);
    expect((await get('/api/me', token)).status).toBe(401);
  });
});

describe('GET /api/users/:username', () => {
  it('finds a profile without regard to case', async () => {
    const token = await registerAndToken('Pepe_67');
    const response = await get('/api/users/PEPE_67', token);
    const body = (await response.json()) as { username: string; createdAt: string };
    expect(body.username).toBe('Pepe_67');
    expect(Number.isNaN(Date.parse(body.createdAt))).toBe(false);
  });

  it('answers 404 for an unknown name and 401 without a session', async () => {
    const token = await registerAndToken('Pepe_67');
    expect((await get('/api/users/nadie', token)).status).toBe(404);
    expect((await get('/api/users/Pepe_67')).status).toBe(401);
  });
});
