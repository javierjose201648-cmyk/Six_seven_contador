import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  COUNTDOWN_LEAD_MS,
  COUNTDOWN_MS,
  MATCH_DURATION_MS,
  QUEUE_HEARTBEAT_MS,
  QUEUE_STALE_MS,
  READY_TIMEOUT_MS,
} from '../../shared/gameRules';
import type { MatchDto, MeResponse } from '../../shared/protocol';
import { matchIdOf, player, queue } from './players';
import type { Player } from './players';
import { createTestApp } from './testApp';

let t: Awaited<ReturnType<typeof createTestApp>>;
let ana: Player;
let beto: Player;
let carla: Player;

beforeEach(async () => {
  t = await createTestApp();
  ana = await player(t, 'Ana_67');
  beto = await player(t, 'Beto_67');
  carla = await player(t, 'Carla_67');
});
afterEach(async () => {
  await t.pg.close();
});

const match = async (who: Player, id: string) =>
  (await (await who.get(`/api/matches/${id}`)).json()) as MatchDto;
const me = async (who: Player) => (await (await who.get('/api/me')).json()) as MeResponse;
const found = (who: Player) =>
  t.notifier.sent.filter((s) => s.to === who.id && s.notice.type === 'match.found');
const matchCount = async () =>
  (await t.pg.query<{ n: number }>('select count(*)::int as n from public.matches')).rows[0]!.n;
const queuedCount = async () =>
  (await t.pg.query<{ n: number }>('select count(*)::int as n from public.queue_entries')).rows[0]!
    .n;

describe('joining the queue', () => {
  it('waits alone and pairs with the next one, telling both', async () => {
    const since = t.clock.now;
    expect(await queue(ana, 'join')).toEqual({ waiting: { since } });
    t.clock.now += 1000;
    const id = matchIdOf(await queue(beto, 'join'));
    expect(await match(ana, id)).toMatchObject({
      mode: 'random',
      status: 'waiting_ready',
      opponent: { username: 'Beto_67' },
    });
    expect(found(ana)).toHaveLength(1);
    expect(found(beto)).toHaveLength(1);
    expect(await queuedCount()).toBe(0);
    // A lost notice: the next heartbeat says the same.
    expect(await queue(ana, 'heartbeat')).toEqual({ matched: { id } });
  });

  it('pairs the first two of three and leaves the third waiting', async () => {
    await queue(ana, 'join');
    const id = matchIdOf(await queue(beto, 'join'));
    expect(await queue(carla, 'join')).toHaveProperty('waiting.since');
    expect((await match(ana, id)).opponent.username).toBe('Beto_67');
    expect(await queuedCount()).toBe(1);
  });

  it('makes only one pair of three that join at once', async () => {
    const responses = await Promise.all([ana, beto, carla].map((who) => queue(who, 'join')));
    expect(responses.filter((r) => 'matched' in r)).toHaveLength(1);
    expect(await matchCount()).toBe(1);
    // The one who was matched while waiting learns it from the notice or the heartbeat.
    const beats = await Promise.all([ana, beto, carla].map((who) => queue(who, 'heartbeat')));
    expect(beats.filter((r) => 'matched' in r)).toHaveLength(2);
    expect(await queuedCount()).toBe(1);
  });

  it('keeps my place when I join again', async () => {
    const since = t.clock.now;
    await queue(ana, 'join');
    t.clock.now += QUEUE_HEARTBEAT_MS;
    expect(await queue(ana, 'join')).toEqual({ waiting: { since } });
    expect(await queuedCount()).toBe(1);
  });

  it('answers my match instead of queueing me while I have one', async () => {
    await queue(ana, 'join');
    const id = matchIdOf(await queue(beto, 'join'));
    expect(await queue(ana, 'join')).toEqual({ matched: { id } });
    expect(await queuedCount()).toBe(0);
  });

  it('needs a session', async () => {
    for (const action of ['join', 'heartbeat', 'leave']) {
      const response = await t.app.request(`/api/queue/${action}`, { method: 'POST' });
      expect(response.status).toBe(401);
    }
  });
});

describe('leaving the queue', () => {
  it('takes me out when I cancel, and a late heartbeat does not bring me back', async () => {
    await queue(ana, 'join');
    expect(await queue(ana, 'leave')).toEqual({ waiting: null });
    expect(await queue(ana, 'heartbeat')).toEqual({ waiting: null });
    expect(await queue(beto, 'join')).toHaveProperty('waiting.since');
  });

  it('drops after 15 s whoever closed the tab without saying', async () => {
    await queue(ana, 'join');
    t.clock.now += QUEUE_STALE_MS;
    expect(await queue(beto, 'join')).toHaveProperty('waiting.since');
    expect(await queuedCount()).toBe(1);
    expect(await queue(ana, 'heartbeat')).toEqual({ waiting: null });
  });

  it('keeps whoever goes on beating', async () => {
    await queue(ana, 'join');
    for (let beat = 0; beat < 6; beat++) {
      t.clock.now += QUEUE_HEARTBEAT_MS;
      await queue(ana, 'heartbeat');
    }
    expect(await queue(beto, 'join')).toHaveProperty('matched');
  });

  it('answers the match made just before I left', async () => {
    await queue(ana, 'join');
    const id = matchIdOf(await queue(beto, 'join'));
    expect(await queue(ana, 'leave')).toEqual({ matched: { id } });
  });
});

describe('a match that never starts', () => {
  /** Ana waited and says ready; Beto never does. */
  async function readyAlone() {
    const since = t.clock.now;
    await queue(ana, 'join');
    t.clock.now += 1000;
    const id = matchIdOf(await queue(beto, 'join'));
    await ana.post(`/api/matches/${id}/ready`);
    return { id, since };
  }

  it('sends who was ready back to their place in the line', async () => {
    const { id, since } = await readyAlone();
    t.clock.now += READY_TIMEOUT_MS;
    expect((await match(ana, id)).endReason).toBe('ready_timeout');
    expect(await queuedCount()).toBe(1);
    expect(await queue(ana, 'join')).toEqual({ waiting: { since } });
  });

  it('avoids pairing them again while somebody else is waiting', async () => {
    const { id } = await readyAlone();
    // Carla waits meanwhile; then the match closes and Ana is back, ahead of her.
    await queue(carla, 'join');
    for (let waited = 0; waited < READY_TIMEOUT_MS; waited += QUEUE_HEARTBEAT_MS) {
      t.clock.now += QUEUE_HEARTBEAT_MS;
      await queue(carla, 'heartbeat');
    }
    await match(ana, id);
    const next = matchIdOf(await queue(beto, 'join'));
    expect((await match(beto, next)).opponent.username).toBe('Carla_67');
  });

  it('does not bring back a player who is long gone', async () => {
    const { id } = await readyAlone();
    t.clock.now += READY_TIMEOUT_MS + QUEUE_STALE_MS;
    // Beto opening the app is what closes it, long after.
    await me(beto);
    expect((await match(beto, id)).status).toBe('cancelled');
    expect(await queue(carla, 'join')).toHaveProperty('waiting.since');
  });

  it('sends nobody back when someone pressed leave', async () => {
    const { id } = await readyAlone();
    await beto.post(`/api/matches/${id}/leave`);
    expect(await queuedCount()).toBe(0);
  });
});

describe('a random battle', () => {
  it('adds the victory to the profile', async () => {
    await queue(ana, 'join');
    const id = matchIdOf(await queue(beto, 'join'));
    await ana.post(`/api/matches/${id}/ready`);
    await beto.post(`/api/matches/${id}/ready`);
    const zero = t.clock.now + COUNTDOWN_LEAD_MS + COUNTDOWN_MS;
    for (let s = 1; s < MATCH_DURATION_MS / 1000; s++) {
      t.clock.now = zero + s * 1000;
      await ana.post(`/api/matches/${id}/score`, { count: Math.min(10, s), seq: s });
      await beto.post(`/api/matches/${id}/score`, { count: Math.min(7, s), seq: s });
    }
    t.clock.now = zero + MATCH_DURATION_MS + 100;
    await ana.post(`/api/matches/${id}/final`, { count: 10 });
    await beto.post(`/api/matches/${id}/final`, { count: 7 });
    expect((await me(ana)).user).toMatchObject({ wins: 1, losses: 0, draws: 0 });
    expect((await me(beto)).user).toMatchObject({ wins: 0, losses: 1, draws: 0 });
  });
});
