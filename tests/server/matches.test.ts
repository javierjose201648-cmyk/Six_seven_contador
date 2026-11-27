import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  COUNTDOWN_LEAD_MS,
  COUNTDOWN_MS,
  FINAL_SCORE_GRACE_MS,
  MATCH_DURATION_MS,
  READY_TIMEOUT_MS,
} from '../../shared/gameRules';
import type { MatchDto, MeResponse } from '../../shared/protocol';
import { createTestApp } from './testApp';

const START = COUNTDOWN_LEAD_MS + COUNTDOWN_MS;

interface Player {
  id: string;
  get(path: string): Promise<Response>;
  post(path: string, body?: unknown): Promise<Response>;
}

let t: Awaited<ReturnType<typeof createTestApp>>;
let ana: Player;
let beto: Player;

async function player(username: string): Promise<Player> {
  const response = await t.app.request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password: 'secreto123' }),
  });
  const { user } = (await response.json()) as { user: { id: string } };
  const headers = { Authorization: `Bearer token-${user.id}`, 'Content-Type': 'application/json' };
  return {
    id: user.id,
    get: async (path) => t.app.request(path, { headers }),
    post: async (path, body) =>
      t.app.request(path, {
        method: 'POST',
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
  };
}

beforeEach(async () => {
  t = await createTestApp({ devRoutes: true });
  ana = await player('Ana_67');
  beto = await player('Beto_67');
});
afterEach(async () => {
  await t.pg.close();
});

async function createMatch(): Promise<string> {
  const response = await ana.post('/api/dev/match', { opponent: 'beto_67' });
  expect(response.status).toBe(201);
  return ((await response.json()) as { matchId: string }).matchId;
}

const view = async (response: Response) => (await response.json()) as MatchDto;
const me = async (who: Player) => (await (await who.get('/api/me')).json()) as MeResponse;
const noticesFor = (who: Player) =>
  t.notifier.sent.filter((sent) => sent.to === who.id).map((sent) => sent.notice.type);

/** Both ready; `zero` is the moment of the "¡YA!". */
async function startedMatch() {
  const id = await createMatch();
  await ana.post(`/api/matches/${id}/ready`);
  await beto.post(`/api/matches/${id}/ready`);
  return { id, zero: t.clock.now + START };
}

/** Both report once per second, rising 3 per second up to each target. */
async function play(id: string, zero: number, targets: [number, number], from = 1, to = 59) {
  for (let s = from; s <= to; s++) {
    t.clock.now = zero + s * 1000;
    await ana.post(`/api/matches/${id}/score`, { count: Math.min(targets[0], s * 3), seq: s });
    await beto.post(`/api/matches/${id}/score`, { count: Math.min(targets[1], s * 3), seq: s });
  }
}

async function end(id: string, zero: number, counts: [number, number]) {
  t.clock.now = zero + MATCH_DURATION_MS + 100;
  await ana.post(`/api/matches/${id}/final`, { count: counts[0] });
  return view(await beto.post(`/api/matches/${id}/final`, { count: counts[1] }));
}

describe('a whole match', () => {
  it('goes from found to finished and adds to both records', async () => {
    const id = await createMatch();
    expect(noticesFor(ana)).toEqual(['match.found']);
    expect(noticesFor(beto)).toEqual(['match.found']);
    expect((await me(beto)).activeMatch).toEqual({ id });

    expect((await view(await ana.post(`/api/matches/${id}/ready`))).status).toBe('waiting_ready');
    const countdown = await view(await beto.post(`/api/matches/${id}/ready`));
    expect(countdown).toMatchObject({ status: 'countdown', startsAt: t.clock.now + START });
    const zero = countdown.startsAt!;

    await play(id, zero, [20, 15]);
    const result = await end(id, zero, [21, 15]);
    expect(result).toMatchObject({
      status: 'finished',
      result: 'loss',
      you: { score: 15 },
      opponent: { username: 'Ana_67', score: 21 },
      stats: { wins: 0, losses: 1, draws: 0 },
    });
    expect((await me(ana)).user).toMatchObject({ wins: 1, losses: 0, draws: 0 });
    expect((await me(ana)).activeMatch).toBeNull();
    expect(noticesFor(ana)).toEqual(['match.found', 'match.countdown', 'match.ended']);

    // Late counts change nothing, and records are not added twice.
    await beto.post(`/api/matches/${id}/final`, { count: 99 });
    expect((await view(await ana.get(`/api/matches/${id}`))).opponent.score).toBe(15);
    expect((await me(beto)).user).toMatchObject({ losses: 1 });
  });

  it('adds a draw to both with 15 against 15', async () => {
    const { id, zero } = await startedMatch();
    await play(id, zero, [15, 15]);
    await end(id, zero, [15, 15]);
    expect((await me(ana)).user).toMatchObject({ wins: 0, losses: 0, draws: 1 });
    expect((await me(beto)).user).toMatchObject({ wins: 0, losses: 0, draws: 1 });
  });

  it('starts once when both say ready at the same instant', async () => {
    const id = await createMatch();
    await Promise.all([
      ana.post(`/api/matches/${id}/ready`),
      beto.post(`/api/matches/${id}/ready`),
    ]);
    expect((await view(await ana.get(`/api/matches/${id}`))).status).toBe('countdown');
    expect(noticesFor(ana).filter((type) => type === 'match.countdown')).toHaveLength(1);
  });

  it('lets who stays win after the other leaves, and tells them', async () => {
    const { id, zero } = await startedMatch();
    await play(id, zero, [12, 9], 1, 25);
    t.clock.now = zero + 25_500;
    const gone = await view(await ana.post(`/api/matches/${id}/leave`));
    expect(gone).toMatchObject({ status: 'playing', you: { left: true, score: 12 } });
    expect(noticesFor(beto)).toContain('match.opponentLeft');

    const stuck = await view(await ana.post(`/api/matches/${id}/score`, { count: 40, seq: 99 }));
    expect(stuck.you.score).toBe(12);
    await play(id, zero, [12, 13], 26, 59);
    const result = await end(id, zero, [12, 13]);
    expect(result).toMatchObject({ result: 'win', endReason: 'opponent_left' });
    expect((await me(ana)).user.losses).toBe(1);
  });

  it('closes an abandoned match when its player opens the app again', async () => {
    const id = await createMatch();
    t.clock.now += READY_TIMEOUT_MS;
    expect((await me(ana)).activeMatch).toBeNull();
    expect((await view(await ana.get(`/api/matches/${id}`))).endReason).toBe('ready_timeout');
    expect((await me(ana)).user).toMatchObject({ wins: 0, losses: 0, draws: 0 });
  });

  it('closes after the grace when a final count never arrives', async () => {
    const { id, zero } = await startedMatch();
    await play(id, zero, [8, 7]);
    t.clock.now = zero + MATCH_DURATION_MS + FINAL_SCORE_GRACE_MS;
    expect(await view(await beto.get(`/api/matches/${id}`))).toMatchObject({
      status: 'finished',
      result: 'loss',
    });
  });
});

describe('one match at a time', () => {
  it('refuses a second match while one is open, and allows it after', async () => {
    await createMatch();
    const carla = await player('Carla_67');
    expect((await carla.post('/api/dev/match', { opponent: 'Beto_67' })).status).toBe(409);
    t.clock.now += READY_TIMEOUT_MS;
    expect((await carla.post('/api/dev/match', { opponent: 'Beto_67' })).status).toBe(201);
  });

  it('creates only one of two simultaneous matches', async () => {
    const carla = await player('Carla_67');
    const responses = await Promise.all([
      ana.post('/api/dev/match', { opponent: 'Beto_67' }),
      carla.post('/api/dev/match', { opponent: 'Ana_67' }),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
  });
});

describe('access', () => {
  it('hides a match from anybody else and from visitors', async () => {
    const id = await createMatch();
    const carla = await player('Carla_67');
    expect((await carla.get(`/api/matches/${id}`)).status).toBe(404);
    expect((await carla.post(`/api/matches/${id}/leave`)).status).toBe(404);
    expect((await t.app.request(`/api/matches/${id}`)).status).toBe(401);
    expect((await ana.get('/api/matches/not-an-id')).status).toBe(404);
    expect((await view(await ana.get(`/api/matches/${id}`))).status).toBe('waiting_ready');
  });

  it('rejects bad bodies', async () => {
    const { id } = await startedMatch();
    for (const body of [{ count: -1, seq: 1 }, { count: 1.5, seq: 1 }, { count: 1 }, 'x']) {
      expect((await ana.post(`/api/matches/${id}/score`, body)).status).toBe(400);
    }
    expect((await ana.post(`/api/matches/${id}/final`, {})).status).toBe(400);
  });

  it('refuses a test match with oneself or with nobody', async () => {
    expect((await ana.post('/api/dev/match', { opponent: 'Ana_67' })).status).toBe(400);
    expect((await ana.post('/api/dev/match', { opponent: 'nadie' })).status).toBe(404);
  });

  it('has no test route unless it is turned on', async () => {
    const off = await createTestApp();
    const response = await off.app.request('/api/dev/match', { method: 'POST', body: '{}' });
    expect(response.status).toBe(404);
    await off.pg.close();
  });
});
