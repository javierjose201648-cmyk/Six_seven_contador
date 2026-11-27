import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  COUNTDOWN_LEAD_MS,
  COUNTDOWN_MS,
  INVITE_TTL_MS,
  MATCH_DURATION_MS,
} from '../../shared/gameRules';
import type {
  CreateInviteResponse,
  InvitesResponse,
  MatchDto,
  MeResponse,
} from '../../shared/protocol';
import { matchIdOf, player, queue } from './players';
import type { Player } from './players';
import { createTestApp } from './testApp';

let t: Awaited<ReturnType<typeof createTestApp>>;
let ana: Player;
let beto: Player;
let carla: Player;

async function befriend(a: Player, b: Player, bName: string): Promise<void> {
  await a.post('/api/friends/requests', { username: bName });
  const { incoming } = (await (await b.get('/api/friends/requests')).json()) as {
    incoming: { id: string }[];
  };
  await b.post(`/api/friends/requests/${incoming[0]!.id}/accept`);
}

beforeEach(async () => {
  t = await createTestApp();
  ana = await player(t, 'Ana_67');
  beto = await player(t, 'Beto_67');
  carla = await player(t, 'Carla_67');
  await befriend(ana, beto, 'Beto_67');
  await befriend(ana, carla, 'Carla_67');
  await befriend(beto, carla, 'Carla_67');
  t.notifier.sent.length = 0;
});
afterEach(async () => {
  await t.pg.close();
});

const json = async <T>(response: Response) => (await response.json()) as T;
const invites = async (who: Player) => json<InvitesResponse>(await who.get('/api/invites'));
const invite = (from: Player, to: Player) => from.post('/api/invites', { toUserId: to.id });
const noticesFor = (who: Player) =>
  t.notifier.sent.filter((sent) => sent.to === who.id).map((sent) => sent.notice.type);
const errorOf = async (response: Response) =>
  (await json<{ error: { code: string } }>(response)).error.code;
const me = async (who: Player) => json<MeResponse>(await who.get('/api/me'));
const count = async (table: string) =>
  (await t.pg.query<{ n: number }>(`select count(*)::int as n from public.${table}`)).rows[0]!.n;

async function sentId(from: Player, to: Player): Promise<string> {
  const response = await json<CreateInviteResponse>(await invite(from, to));
  if (!('invite' in response)) throw new Error('no invite');
  return response.invite.id;
}

describe('challenging a friend', () => {
  it('invites for 30 s, and accepting starts a friend match for both', async () => {
    const response = await invite(ana, beto);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      invite: {
        from: { username: 'Ana_67' },
        to: { username: 'Beto_67' },
        expiresAt: t.clock.now + INVITE_TTL_MS,
      },
    });
    expect(noticesFor(beto)).toEqual(['battle.inviteReceived']);
    const { incoming } = await invites(beto);
    expect(incoming).toHaveLength(1);
    expect((await invites(ana)).outgoing?.id).toBe(incoming[0]!.id);

    const id = incoming[0]!.id;
    // Only the invited one accepts.
    expect((await ana.post(`/api/invites/${id}/accept`)).status).toBe(404);
    const accepted = await beto.post(`/api/invites/${id}/accept`);
    expect(accepted.status).toBe(201);
    const matchId = (await json<{ matched: { id: string } }>(accepted)).matched.id;

    expect(await json<MatchDto>(await ana.get(`/api/matches/${matchId}`))).toMatchObject({
      mode: 'friend',
      status: 'waiting_ready',
      opponent: { username: 'Beto_67' },
    });
    expect((await me(beto)).activeMatch).toEqual({ id: matchId });
    expect(noticesFor(ana)).toEqual(['match.found']);
    expect(await invites(ana)).toEqual({ incoming: [], outgoing: null });
  });

  it('adds a friend battle to both records like any other', async () => {
    const id = await sentId(ana, beto);
    const { matched } = await json<{ matched: { id: string } }>(
      await beto.post(`/api/invites/${id}/accept`),
    );
    await ana.post(`/api/matches/${matched.id}/ready`);
    await beto.post(`/api/matches/${matched.id}/ready`);
    const zero = t.clock.now + COUNTDOWN_LEAD_MS + COUNTDOWN_MS;
    for (let s = 1; s < 60; s++) {
      t.clock.now = zero + s * 1000;
      await ana.post(`/api/matches/${matched.id}/score`, { count: Math.min(9, s), seq: s });
      await beto.post(`/api/matches/${matched.id}/score`, { count: Math.min(5, s), seq: s });
    }
    t.clock.now = zero + MATCH_DURATION_MS + 100;
    await ana.post(`/api/matches/${matched.id}/final`, { count: 9 });
    await beto.post(`/api/matches/${matched.id}/final`, { count: 5 });
    expect((await me(ana)).user).toMatchObject({ wins: 1, losses: 0 });
    expect((await me(beto)).user).toMatchObject({ wins: 0, losses: 1 });
  });

  it('expires after 30 s and tells the other', async () => {
    const id = await sentId(ana, beto);
    t.clock.now += INVITE_TTL_MS;
    t.notifier.sent.length = 0;
    expect(await invites(ana)).toEqual({ incoming: [], outgoing: null });
    expect(noticesFor(beto)).toEqual(['battle.inviteExpired']);
    expect(await errorOf(await beto.post(`/api/invites/${id}/accept`))).toBe('invite_gone');
    expect(await count('matches')).toBe(0);
    // A new one may be sent.
    expect((await invite(ana, beto)).status).toBe(201);
  });

  it('declines and cancels, telling the other', async () => {
    const first = await sentId(ana, beto);
    expect((await beto.post(`/api/invites/${first}/decline`)).status).toBe(200);
    expect(noticesFor(ana)).toEqual(['battle.inviteDeclined']);
    expect(await errorOf(await beto.post(`/api/invites/${first}/accept`))).toBe('invite_gone');

    const second = await sentId(ana, beto);
    expect((await beto.delete(`/api/invites/${second}`)).status).toBe(404);
    expect((await ana.delete(`/api/invites/${second}`)).status).toBe(200);
    expect(noticesFor(beto).at(-1)).toBe('battle.inviteCancelled');
    expect(await errorOf(await beto.post(`/api/invites/${second}/accept`))).toBe('invite_gone');
  });

  it('sends one at a time, and the same one again is the same', async () => {
    const id = await sentId(ana, beto);
    expect(await sentId(ana, beto)).toBe(id);
    expect(noticesFor(beto)).toHaveLength(1);
    expect(await errorOf(await invite(ana, carla))).toBe('invite_pending');
  });

  it('only reaches friends', async () => {
    const dani = await player(t, 'Dani_67');
    expect(await errorOf(await invite(ana, dani))).toBe('not_friends');
    expect((await invite(ana, ana)).status).toBe(400);
    expect((await ana.post('/api/invites', { toUserId: crypto.randomUUID() })).status).toBe(404);
    expect((await ana.post('/api/invites', {})).status).toBe(400);
  });

  it('does not reach a friend who is in a match', async () => {
    await queue(beto, 'join');
    matchIdOf(await queue(carla, 'join'));
    const response = await invite(ana, beto);
    expect(response.status).toBe(409);
    expect(await errorOf(response)).toBe('match_busy');
    expect(await errorOf(await invite(beto, ana))).toBe('match_busy');
  });

  it('makes one match when accepted twice at once', async () => {
    const id = await sentId(ana, beto);
    const responses = await Promise.all([
      beto.post(`/api/invites/${id}/accept`),
      beto.post(`/api/invites/${id}/accept`),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await count('matches')).toBe(1);
  });

  it('starts the match when both invite each other', async () => {
    await sentId(ana, beto);
    expect(await json(await invite(beto, ana))).toHaveProperty('matched.id');
    expect(await count('matches')).toBe(1);

    await beto.post(`/api/matches/${(await me(beto)).activeMatch!.id}/leave`);
    const both = await Promise.all([invite(ana, beto), invite(beto, ana)]);
    expect(both.map((r) => r.status)).toEqual([201, 201]);
    expect(await count('matches')).toBe(2);
  });
});

describe('invitations, the queue and matches', () => {
  it('leaves the queue when a challenge is accepted', async () => {
    await queue(beto, 'join');
    const id = await sentId(ana, beto);
    await beto.post(`/api/invites/${id}/accept`);
    expect(await count('queue_entries')).toBe(0);
    const dani = await player(t, 'Dani_67');
    expect(await queue(dani, 'join')).toHaveProperty('waiting.since');
  });

  it('does not wait in the queue while waiting for a friend', async () => {
    await queue(ana, 'join');
    await sentId(ana, beto);
    expect(await count('queue_entries')).toBe(0);
    const join = await ana.post('/api/queue/join');
    expect(join.status).toBe(409);
    expect(await errorOf(join)).toBe('invite_pending');
    t.clock.now += INVITE_TTL_MS;
    expect(await queue(ana, 'join')).toHaveProperty('waiting.since');
  });

  it('cancels every pending invitation of whoever enters a match, and says so', async () => {
    // Ana invites Beto, and Carla invites Ana.
    await sentId(ana, beto);
    await sentId(carla, ana);
    t.notifier.sent.length = 0;
    await queue(ana, 'join').catch(() => {});
    await queue(beto, 'join');
    const dani = await player(t, 'Dani_67');
    // Ana could not join (her invitation is pending): Beto is paired with Dani.
    matchIdOf(await queue(dani, 'join'));
    expect(noticesFor(ana)).toContain('battle.inviteCancelled');
    expect(await invites(ana)).toMatchObject({ outgoing: null, incoming: [{}] });
    expect(await invites(beto)).toEqual({ incoming: [], outgoing: null });
  });
});
