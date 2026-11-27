/** Plan 08: limits against spam, flagged matches and account deletion, against PGlite. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RATE_LIMITS } from '../../server/config';
import {
  COUNT_RATE_MARGIN,
  COUNTDOWN_LEAD_MS,
  COUNTDOWN_MS,
  MATCH_DURATION_MS,
  MAX_COUNT_RATE,
} from '../../shared/gameRules';
import { DELETED_PLAYER_NAME } from '../../shared/protocol';
import type { FriendsResponse, InvitesResponse, MatchDto, MeResponse } from '../../shared/protocol';
import { matchIdOf, player, queue } from './players';
import type { Player } from './players';
import { createTestApp } from './testApp';

const START = COUNTDOWN_LEAD_MS + COUNTDOWN_MS;

let t: Awaited<ReturnType<typeof createTestApp>>;

beforeEach(async () => {
  t = await createTestApp();
});
afterEach(async () => {
  await t.pg.close();
});

const json = async <T>(response: Response | Promise<Response>) =>
  (await (await response).json()) as T;
const statusOf = async (response: Promise<Response>) => (await response).status;
const errorOf = async (response: Promise<Response>) =>
  (await json<{ error: { code: string } }>(response)).error.code;

/** Both ready; `zero` is the moment of the "¡YA!". */
async function startedMatch(ana: Player, beto: Player) {
  await queue(ana, 'join');
  const id = matchIdOf(await queue(beto, 'join'));
  await ana.post(`/api/matches/${id}/ready`);
  await beto.post(`/api/matches/${id}/ready`);
  return { id, zero: t.clock.now + START };
}

async function befriend(from: Player, to: Player, toName: string) {
  await from.post('/api/friends/requests', { username: toName });
  const { incoming } = await json<{ incoming: { id: string }[] }>(to.get('/api/friends/requests'));
  await to.post(`/api/friends/requests/${incoming[0]!.id}/accept`);
}

const register = (username: string, address: string) =>
  t.app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'x-forwarded-for': address },
    body: JSON.stringify({ username, password: 'secreto123' }),
  });

describe('limits against spam', () => {
  /** `allowed` requests pass, the next one does not, and after the window they pass again. */
  async function expectLimit(
    request: () => Promise<Response>,
    rule: { limit: number; windowMs: number },
  ) {
    for (let i = 0; i < rule.limit; i++) expect((await request()).status).not.toBe(429);
    const refused = await request();
    expect(refused.status).toBe(429);
    expect(await json(refused)).toMatchObject({ error: { code: 'rate_limited' } });
    t.clock.now += rule.windowMs - 1;
    expect((await request()).status).toBe(429);
    t.clock.now += 1;
    expect((await request()).status).not.toBe(429);
  }

  it('matches the table of Plan 08', () => {
    const minute = 60_000;
    expect(RATE_LIMITS).toEqual({
      register: { limit: 3, windowMs: 60 * minute },
      search: { limit: 30, windowMs: minute },
      friendRequest: { limit: 20, windowMs: 60 * minute },
      invite: { limit: 5, windowMs: minute },
      score: { limit: 3, windowMs: 1000 },
    });
  });

  it('lets 30 searches per minute through, per user', async () => {
    const ana = await player(t, 'Ana_67');
    const beto = await player(t, 'Beto_67');
    await expectLimit(() => ana.get('/api/users/search?q=be'), RATE_LIMITS.search);
    for (let i = 0; i < RATE_LIMITS.search.limit; i++) await ana.get('/api/users/search?q=be');
    expect(await statusOf(ana.get('/api/users/search?q=be'))).toBe(429);
    expect(await statusOf(beto.get('/api/users/search?q=an'))).toBe(200);
  });

  it('lets 20 friend requests per hour through', async () => {
    const ana = await player(t, 'Ana_67');
    await expectLimit(
      () => ana.post('/api/friends/requests', { username: 'nadie' }),
      RATE_LIMITS.friendRequest,
    );
  });

  it('lets 5 invitations per minute through', async () => {
    const ana = await player(t, 'Ana_67');
    await expectLimit(
      () => ana.post('/api/invites', { toUserId: crypto.randomUUID() }),
      RATE_LIMITS.invite,
    );
  });

  it('lets 3 scores per second through', async () => {
    const ana = await player(t, 'Ana_67');
    const { id } = await startedMatch(ana, await player(t, 'Beto_67'));
    t.clock.now += START;
    let seq = 0;
    await expectLimit(
      () => ana.post(`/api/matches/${id}/score`, { count: 1, seq: ++seq }),
      RATE_LIMITS.score,
    );
  });

  it('counts requests that arrive together', async () => {
    const ana = await player(t, 'Ana_67');
    const answers = await Promise.all(
      Array.from({ length: 8 }, () => ana.post('/api/invites', { toUserId: crypto.randomUUID() })),
    );
    expect(answers.filter((answer) => answer.status === 429)).toHaveLength(3);
  });

  it('creates 3 accounts per hour from one address', async () => {
    for (const name of ['uno_67', 'dos_67', 'tres_67']) {
      expect((await register(name, '203.0.113.7')).status).toBe(201);
    }
    expect((await register('cuatro_67', '203.0.113.7')).status).toBe(429);
    expect((await register('cinco_67', '203.0.113.8')).status).toBe(201);
    t.clock.now += RATE_LIMITS.register.windowMs;
    expect((await register('cuatro_67', '203.0.113.7')).status).toBe(201);
  });

  it('does not count the registrations that failed', async () => {
    expect((await register('uno_67', '203.0.113.7')).status).toBe(201);
    for (let i = 0; i < 5; i++) {
      expect((await register('uno_67', '203.0.113.7')).status).toBe(409);
      expect((await register('x', '203.0.113.7')).status).toBe(400);
    }
    expect((await register('dos_67', '203.0.113.7')).status).toBe(201);
    expect((await register('tres_67', '203.0.113.7')).status).toBe(201);
    expect((await register('cuatro_67', '203.0.113.7')).status).toBe(429);
  });

  it('does not store the address itself', async () => {
    await register('uno_67', '203.0.113.7');
    const { rows } = await t.pg.query<{ key: string }>('select key from public.rate_limits');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.key).toMatch(/^register:[0-9a-f]{64}$/);
  });

  it('refuses a big body', async () => {
    const answer = await register('a'.repeat(10_000), '203.0.113.7');
    expect(answer.status).toBe(413);
  });
});

describe('cheating', () => {
  it('clips a count of 500 at 5 s and flags the match', async () => {
    const ana = await player(t, 'Ana_67');
    const { id, zero } = await startedMatch(ana, await player(t, 'Beto_67'));
    t.clock.now = zero + 5000;
    const answer = await json<MatchDto>(
      ana.post(`/api/matches/${id}/score`, { count: 500, seq: 1 }),
    );
    expect(answer.you.score).toBe(Math.floor(MAX_COUNT_RATE * 5) + COUNT_RATE_MARGIN);
    const { rows } = await t.pg.query<{ flagged: boolean }>(
      'select flagged from public.matches where id = $1',
      [id],
    );
    expect(rows[0]!.flagged).toBe(true);
  });
});

describe('deleting an account', () => {
  async function playWholeMatch(ana: Player, beto: Player) {
    const { id, zero } = await startedMatch(ana, beto);
    for (let s = 1; s <= 59; s++) {
      t.clock.now = zero + s * 1000;
      await ana.post(`/api/matches/${id}/score`, { count: s, seq: s });
      await beto.post(`/api/matches/${id}/score`, { count: 0, seq: s });
    }
    t.clock.now = zero + MATCH_DURATION_MS + 100;
    await ana.post(`/api/matches/${id}/final`, { count: 59 });
    await beto.post(`/api/matches/${id}/final`, { count: 0 });
    return id;
  }

  it('needs a session', async () => {
    expect((await t.app.request('/api/me', { method: 'DELETE' })).status).toBe(401);
  });

  it('leaves the rival their match, with "Jugador eliminado", and their record', async () => {
    const ana = await player(t, 'Ana_67');
    const beto = await player(t, 'Beto_67');
    const id = await playWholeMatch(ana, beto);

    expect(await statusOf(ana.delete('/api/me'))).toBe(200);
    const seen = await json<MatchDto>(beto.get(`/api/matches/${id}`));
    expect(seen).toMatchObject({
      status: 'finished',
      result: 'loss',
      you: { score: 0 },
      opponent: { id: null, username: DELETED_PLAYER_NAME, score: 59 },
      stats: { wins: 0, losses: 1, draws: 0 },
    });
    expect(await statusOf(ana.get('/api/me'))).toBe(401);
    expect(await statusOf(beto.get('/api/users/Ana_67'))).toBe(404);
    // The name is free again.
    expect((await register('Ana_67', '203.0.113.7')).status).toBe(201);
    // And Beto can keep playing.
    expect(await queue(beto, 'join')).toHaveProperty('waiting');
  });

  it('removes friendships, requests, invitations and the place in the queue', async () => {
    const ana = await player(t, 'Ana_67');
    const beto = await player(t, 'Beto_67');
    const carla = await player(t, 'Carla_67');
    await befriend(ana, beto, 'Beto_67');
    await carla.post('/api/friends/requests', { username: 'Ana_67' });
    await beto.post('/api/invites', { toUserId: ana.id });
    t.notifier.sent.length = 0;

    expect(await statusOf(ana.delete('/api/me'))).toBe(200);
    expect(await json<FriendsResponse>(beto.get('/api/friends'))).toEqual({ friends: [] });
    expect(await json(carla.get('/api/friends/requests'))).toEqual({ incoming: [], outgoing: [] });
    expect(await json<InvitesResponse>(beto.get('/api/invites'))).toEqual({
      incoming: [],
      outgoing: null,
    });
    const told = (who: Player) =>
      t.notifier.sent.filter((sent) => sent.to === who.id).map((sent) => sent.notice.type);
    expect(told(beto)).toEqual(['friend.removed', 'battle.inviteCancelled']);
    expect(told(carla)).toEqual(['friend.removed']);
  });

  // As when the owner deletes somebody from the Supabase panel.
  it('lets the match end when an account disappears in the middle of it', async () => {
    const ana = await player(t, 'Ana_67');
    const beto = await player(t, 'Beto_67');
    const { id, zero } = await startedMatch(ana, beto);
    t.clock.now = zero + 1000;
    await beto.post(`/api/matches/${id}/score`, { count: 3, seq: 1 });
    await t.auth.deleteUser(ana.id);
    for (let s = 5; s <= 55; s += 5) {
      t.clock.now = zero + s * 1000;
      await beto.post(`/api/matches/${id}/score`, { count: 3 + s, seq: s });
    }
    t.clock.now = zero + MATCH_DURATION_MS + 100;
    const end = await json<MatchDto>(beto.post(`/api/matches/${id}/final`, { count: 58 }));
    expect(end).toMatchObject({
      status: 'finished',
      result: 'win',
      endReason: 'opponent_left',
      opponent: { username: DELETED_PLAYER_NAME },
      stats: { wins: 1 },
    });
  });

  it('is refused in the middle of a match', async () => {
    const ana = await player(t, 'Ana_67');
    await startedMatch(ana, await player(t, 'Beto_67'));
    expect(await errorOf(ana.delete('/api/me'))).toBe('match_busy');
    expect(await json<MeResponse>(ana.get('/api/me'))).toHaveProperty('user');
  });
});
