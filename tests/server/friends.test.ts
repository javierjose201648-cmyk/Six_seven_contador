import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FRIEND_LIMITS } from '../../server/config';
import type {
  FriendRequestsResponse,
  FriendsResponse,
  SearchResponse,
} from '../../shared/protocol';
import { player } from './players';
import type { Player } from './players';
import { createTestApp } from './testApp';

let t: Awaited<ReturnType<typeof createTestApp>>;
let ana: Player;
let pepe: Player;

beforeEach(async () => {
  t = await createTestApp();
  ana = await player(t, 'Ana_67');
  pepe = await player(t, 'Pepe_67');
});
afterEach(async () => {
  await t.pg.close();
});

const json = async <T>(response: Response) => (await response.json()) as T;
const friendsOf = async (who: Player) =>
  (await json<FriendsResponse>(await who.get('/api/friends'))).friends.map((f) => f.username);
const requestsOf = async (who: Player) =>
  json<FriendRequestsResponse>(await who.get('/api/friends/requests'));
const search = async (who: Player, q: string) =>
  (await json<SearchResponse>(await who.get(`/api/users/search?q=${q}`))).users;
const send = (who: Player, username: string) =>
  who.post('/api/friends/requests', { username });
const noticesFor = (who: Player) =>
  t.notifier.sent.filter((sent) => sent.to === who.id).map((sent) => sent.notice.type);
const errorOf = async (response: Response) =>
  (await json<{ error: { code: string } }>(response)).error.code;

async function requestId(of: Player): Promise<string> {
  return (await requestsOf(of)).incoming[0]!.id;
}

describe('search', () => {
  it('finds by prefix, with the relation, and never myself', async () => {
    await player(t, 'Pe_dro');
    await player(t, 'Pex');
    expect((await search(ana, 'pe')).map((u) => u.username)).toEqual(['Pe_dro', 'Pepe_67', 'Pex']);
    expect(await search(ana, 'pep')).toMatchObject([
      { username: 'Pepe_67', wins: 0, relation: 'none', requestId: null },
    ]);
    // `_` is a letter of the name, not a wildcard.
    expect((await search(ana, 'pe_')).map((u) => u.username)).toEqual(['Pe_dro']);
    expect(await search(ana, 'an')).toEqual([]);

    await send(ana, 'Pepe_67');
    expect((await search(ana, 'pepe'))[0]).toMatchObject({ relation: 'outgoing' });
    expect((await search(pepe, 'ana'))[0]).toMatchObject({
      relation: 'incoming',
      requestId: await requestId(pepe),
    });
  });

  it('needs two letters and a session', async () => {
    expect((await ana.get('/api/users/search?q=p')).status).toBe(400);
    expect((await ana.get('/api/users/search?q=%25%25')).status).toBe(400);
    expect((await t.app.request('/api/users/search?q=pe')).status).toBe(401);
    expect((await t.app.request('/api/friends')).status).toBe(401);
  });
});

describe('requests', () => {
  it('goes from request to friendship, telling each live', async () => {
    expect(await json(await send(ana, 'pepe_67'))).toEqual({ relation: 'outgoing' });
    expect(noticesFor(pepe)).toEqual(['friend.requestReceived']);
    expect((await requestsOf(pepe)).incoming).toMatchObject([{ user: { username: 'Ana_67' } }]);
    expect((await requestsOf(ana)).outgoing).toMatchObject([{ user: { username: 'Pepe_67' } }]);

    const id = await requestId(pepe);
    // Only the one who received it accepts.
    expect((await ana.post(`/api/friends/requests/${id}/accept`)).status).toBe(404);
    const accepted = await pepe.post(`/api/friends/requests/${id}/accept`);
    expect(await json(accepted)).toEqual({ relation: 'friends' });
    expect(noticesFor(ana)).toEqual(['friend.requestAccepted']);
    expect(await friendsOf(ana)).toEqual(['Pepe_67']);
    expect(await friendsOf(pepe)).toEqual(['Ana_67']);
    expect(await requestsOf(pepe)).toEqual({ incoming: [], outgoing: [] });

    // Accepting twice changes and tells nothing.
    expect((await pepe.post(`/api/friends/requests/${id}/accept`)).status).toBe(200);
    expect(noticesFor(ana)).toHaveLength(1);

    expect(await json(await ana.delete(`/api/friends/${pepe.id}`))).toEqual({ relation: 'none' });
    expect(await friendsOf(pepe)).toEqual([]);
    expect(noticesFor(pepe).at(-1)).toBe('friend.removed');
  });

  it('turns crossed requests into one friendship, also at the same instant', async () => {
    await Promise.all([send(ana, 'Pepe_67'), send(pepe, 'Ana_67')]);
    expect(await friendsOf(ana)).toEqual(['Pepe_67']);
    expect(await requestsOf(ana)).toEqual({ incoming: [], outgoing: [] });
    const rows = await t.pg.query('select * from public.friendships');
    expect(rows.rows).toHaveLength(1);
  });

  it('blocks sending again for 24 h after a rejection, without telling it', async () => {
    await send(ana, 'Pepe_67');
    await pepe.post(`/api/friends/requests/${await requestId(pepe)}/reject`);
    expect(noticesFor(ana)).toEqual([]);
    expect((await requestsOf(ana)).outgoing).toEqual([]);

    t.clock.now += FRIEND_LIMITS.rejectionCooldownMs - 1;
    const again = await send(ana, 'Pepe_67');
    expect(again.status).toBe(409);
    expect(await errorOf(again)).toBe('request_cooldown');
    t.clock.now += 1;
    expect((await send(ana, 'Pepe_67')).status).toBe(200);
  });

  it('cancels only what I sent, and a cancelled one cannot be accepted', async () => {
    await send(ana, 'Pepe_67');
    const id = await requestId(pepe);
    expect((await pepe.delete(`/api/friends/requests/${id}`)).status).toBe(404);
    expect((await ana.delete(`/api/friends/requests/${id}`)).status).toBe(200);
    expect((await pepe.post(`/api/friends/requests/${id}/accept`)).status).toBe(404);
    expect(await friendsOf(pepe)).toEqual([]);
  });

  it('rejects myself, unknown names and nonsense', async () => {
    expect((await send(ana, 'ana_67')).status).toBe(400);
    expect((await send(ana, 'nadie')).status).toBe(404);
    expect((await ana.post('/api/friends/requests', {})).status).toBe(400);
    expect((await ana.post('/api/friends/requests/x/accept')).status).toBe(404);
    expect((await ana.delete(`/api/friends/${pepe.id}`)).status).toBe(404);
  });

  it('stops at 50 pending requests sent', async () => {
    for (let i = 0; i < FRIEND_LIMITS.maxPendingSent; i++) {
      const id = crypto.randomUUID();
      await t.pg.query('insert into auth.users (id) values ($1)', [id]);
      await t.pg.query(
        'insert into public.profiles (id, username, username_lower) values ($1, $2, $2)',
        [id, `x${i}`],
      );
      await t.pg.query(
        `insert into public.friend_requests (from_user_id, to_user_id, status)
         values ($1, $2, 'pending')`,
        [ana.id, id],
      );
    }
    expect(await errorOf(await send(ana, 'Pepe_67'))).toBe('pending_limit');
  });
});
