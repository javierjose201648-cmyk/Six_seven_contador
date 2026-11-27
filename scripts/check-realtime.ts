/**
 * Checks the Realtime channel rules against the real DEVELOPMENT project (they do not run in
 * PGlite). Creates two test users, tries what must work and what must fail, and deletes them.
 *
 *   npm run check:realtime        (reads .env.local; apply the migrations first)
 */
import { createClient } from '@supabase/supabase-js';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { LOBBY_CHANNEL, matchChannel, NOTICE_EVENT, userChannel } from '../shared/protocol';
import { createDb } from '../server/db/client';
import { matches, profiles } from '../server/db/schema';
import { createNotifier } from '../server/realtime/notify';
import { newMatch } from '../shared/matchMachine';
import { toColumns } from '../server/db/matchesRepo';
import { isReplaced, presenceByUser } from '../shared/presence';
import type { LobbyPresence } from '../shared/protocol';
import { joinMatchChannel } from '../src/net/matchChannel';
import { connectRealtime } from '../src/net/realtime';

/** How long something that must not arrive is waited for. */
const SILENCE_MS = 3000;
const TIMEOUT_MS = 10_000;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name} (.env.local)`);
  return value;
}

const url = required('VITE_SUPABASE_URL');
const publicKey = required('VITE_SUPABASE_ANON_KEY');
const secretKey = required('SUPABASE_SERVICE_ROLE_KEY');
const noSession = { auth: { autoRefreshToken: false, persistSession: false } };
const admin = createClient(url, secretKey, noSession);

let failures = 0;
function check(description: string, ok: boolean): void {
  if (!ok) failures++;
  console.log(`${ok ? '  ok ' : 'FALLA'}  ${description}`);
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function until(condition: () => boolean, ms = TIMEOUT_MS): Promise<boolean> {
  const deadline = Date.now() + ms;
  while (!condition() && Date.now() < deadline) await wait(100);
  return condition();
}

/** True if the channel is joined; false if the server refuses it. */
function join(channel: RealtimeChannel): Promise<boolean> {
  return new Promise((resolve) => {
    channel.subscribe((status) => resolve(status === 'SUBSCRIBED'), TIMEOUT_MS);
  });
}

interface Player {
  id: string;
  token: string;
  client: SupabaseClient;
}

const createdIds: string[] = [];
const clients: SupabaseClient[] = [];

function newClient(): SupabaseClient {
  const client = createClient(url, publicKey, noSession);
  clients.push(client);
  return client;
}

async function signIn(email: string, password: string, id: string): Promise<Player> {
  const client = newClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw error ?? new Error('Sin sesión');
  await client.realtime.setAuth();
  return { id, token: data.session.access_token, client };
}

/** Two connections of one new test user, to see whether what one writes reaches the other. */
async function createPlayer(): Promise<[Player, Player]> {
  const email = `check_${crypto.randomUUID().slice(0, 8)}@users.contador67.invalid`;
  const password = crypto.randomUUID();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw error ?? new Error('No se pudo crear el usuario de prueba');
  createdIds.push(data.user.id);
  const id = data.user.id;
  return [await signIn(email, password, id), await signIn(email, password, id)];
}

const privateChannel = (client: SupabaseClient, topic: string, key?: string) =>
  client.channel(topic, {
    config: { private: true, ...(key ? { presence: { key } } : {}) },
  });

/** Joins and collects the notices that arrive. */
async function listen(client: SupabaseClient, topic: string) {
  const received: unknown[] = [];
  const channel = privateChannel(client, topic).on(
    'broadcast',
    { event: NOTICE_EVENT },
    ({ payload }) => received.push(payload),
  );
  return { joined: await join(channel), received, channel };
}

/** What anyone can do from the console: POST to the broadcast endpoint with their own session. */
async function publishAs(token: string, topic: string, payload: unknown): Promise<void> {
  await fetch(new URL('/realtime/v1/api/broadcast', url), {
    method: 'POST',
    headers: {
      apikey: publicKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messages: [{ topic, event: NOTICE_EVENT, payload, private: true }],
    }),
  });
}

/** One tab of the app: its own connection code (src/net/realtime.ts), watched from outside. */
async function openTab(player: Player, tabId: string, openedAt: number) {
  const me: LobbyPresence = { userId: player.id, status: 'idle', tabId, openedAt };
  const seen = { connected: false, notices: 0, entries: [] as LobbyPresence[] };
  const connection = await connectRealtime(player.client, me, {
    onStatus: (connected) => (seen.connected = connected),
    onNotice: () => seen.notices++,
    onPresence: (entries) => (seen.entries = entries),
  });
  return { me, seen, connection };
}

async function checkApp(): Promise<void> {
  console.log('\nCódigo de conexión de la app');
  const [first, second] = await createPlayer();
  const [other] = await createPlayer();

  const tab = await openTab(first, 'vieja', Date.now());
  check('se une a sus canales', await until(() => tab.seen.connected));
  const friend = await openTab(other, 'otro', Date.now());
  check(
    'los dos usuarios se ven en línea',
    await until(
      () =>
        presenceByUser(tab.seen.entries).has(other.id) &&
        presenceByUser(friend.seen.entries).has(first.id),
    ),
  );
  await createNotifier(url, secretKey).toUser(first.id, {
    type: 'match.opponentLeft',
    matchId: crypto.randomUUID(),
    frozenScore: 3,
  });
  check('recibe y valida un aviso de la API', await until(() => tab.seen.notices === 1));

  const newer = await openTab(second, 'nueva', Date.now());
  check(
    'la pestaña vieja se entera de que hay una nueva',
    await until(() => isReplaced(tab.seen.entries, tab.me)),
  );
  check('la nueva se queda', !isReplaced(newer.seen.entries, newer.me));
  await tab.connection.close();
  check(
    'al cerrar la vieja, el usuario sigue en línea una sola vez',
    await until(
      () => friend.seen.entries.filter((entry) => entry.userId === first.id).length === 1,
    ),
  );

  // What the app does when the network comes back: close and open again.
  await newer.connection.close();
  check(
    'al desconectarse, el otro lo ve fuera de línea',
    await until(() => !presenceByUser(friend.seen.entries).has(first.id)),
  );
  const again = await openTab(second, 'nueva', newer.me.openedAt);
  check(
    'vuelve a conectarse con el mismo cliente',
    await until(
      () => again.seen.connected && presenceByUser(friend.seen.entries).has(first.id),
    ),
  );
  await again.connection.close();
  await friend.connection.close();
}

/** A real match row between two test users; deleting the users deletes it all. */
async function checkMatchChannel(): Promise<void> {
  console.log('\nCanal de la partida');
  const [ana] = await createPlayer();
  const [beto] = await createPlayer();
  const [carla] = await createPlayer();
  const db = createDb(required('DATABASE_URL'));
  for (const player of [ana, beto]) {
    const username = `check_${player.id.slice(0, 8)}`;
    await db.insert(profiles).values({ id: player.id, username, usernameLower: username });
  }
  const [match] = await db
    .insert(matches)
    .values({
      mode: 'random',
      player1Id: ana.id,
      player2Id: beto.id,
      ...toColumns(newMatch(Date.now())),
    })
    .returning();
  const id = match!.id;

  const open = (player: Player) => {
    const seen = { scores: [] as number[], present: new Set<string>() };
    const channel = joinMatchChannel(player.client, id, player.id, {
      onScore: (_, count) => seen.scores.push(count),
      onPresence: (userIds) => (seen.present = new Set(userIds)),
    });
    return { channel, seen };
  };
  const first = open(ana);
  const second = open(beto);
  check(
    'los dos jugadores entran a match:<id> y se ven',
    await until(() => first.seen.present.has(beto.id) && second.seen.present.has(ana.id)),
  );
  first.channel.sendScore(7);
  check('el conteo en vivo le llega al rival', await until(() => second.seen.scores.includes(7)));
  check('un tercero no entra', !(await listen(carla.client, matchChannel(id))).joined);
  await first.channel.close();
  await second.channel.close();
}

async function run(): Promise<void> {
  const [ana, anaOtherTab] = await createPlayer();
  const [beto] = await createPlayer();
  const matchTopic = matchChannel(crypto.randomUUID());

  console.log('\nQuién puede escuchar');
  const mine = await listen(ana.client, userChannel(ana.id));
  check('escucho mi canal user:<id>', mine.joined);
  const betoOwn = await listen(beto.client, userChannel(beto.id));
  check('otro usuario escucha el suyo', betoOwn.joined);
  check(
    'no puedo escuchar user:<id de otro>',
    !(await listen(anaOtherTab.client, userChannel(beto.id))).joined,
  );
  check(
    'no puedo escuchar match:<id> de una partida ajena',
    !(await listen(ana.client, matchTopic)).joined,
  );
  const anonymous = newClient();
  check('sin sesión no entro a lobby', !(await listen(anonymous, LOBBY_CHANNEL)).joined);
  check('sin sesión no entro a user:<id>', !(await listen(anonymous, userChannel(ana.id))).joined);

  console.log('\nAvisos de la API');
  const notice = { type: 'match.opponentLeft', matchId: crypto.randomUUID(), frozenScore: 12 };
  await createNotifier(url, secretKey).toUser(ana.id, { ...notice, type: 'match.opponentLeft' });
  check('el aviso de la API llega a user:<id>', await until(() => mine.received.length === 1));

  console.log('\nQuién puede publicar');
  const before = { mine: mine.received.length, beto: betoOwn.received.length };
  await publishAs(ana.token, userChannel(beto.id), notice);
  await publishAs(ana.token, userChannel(ana.id), notice);
  // Also over the WebSocket, from a second connection of my own user.
  const second = await listen(anaOtherTab.client, userChannel(ana.id));
  if (second.joined) {
    await second.channel.send({ type: 'broadcast', event: NOTICE_EVENT, payload: notice });
  }
  await wait(SILENCE_MS);
  check('no puedo publicar en user:<id de otro>', betoOwn.received.length === before.beto);
  check('no puedo publicar ni en mi propio user:<id>', mine.received.length === before.mine);

  console.log('\nPresencia en lobby');
  const lobbyA = privateChannel(ana.client, LOBBY_CHANNEL, ana.id);
  const lobbyB = privateChannel(beto.client, LOBBY_CHANNEL, beto.id);
  const seenByA = () => Object.keys(lobbyA.presenceState());
  lobbyA.on('presence', { event: 'sync' }, () => {});
  lobbyB.on('presence', { event: 'sync' }, () => {});
  const joinedLobby = (await join(lobbyA)) && (await join(lobbyB));
  check('dos usuarios con sesión entran a lobby', joinedLobby);
  if (joinedLobby) {
    await lobbyA.track({ userId: ana.id });
    await lobbyB.track({ userId: beto.id });
    check('veo en línea al que entra', await until(() => seenByA().includes(beto.id)));
    const left = Date.now();
    // Like closing the tab: the socket goes away without saying goodbye to the channel.
    await beto.client.realtime.disconnect();
    const gone = await until(() => !seenByA().includes(beto.id));
    check(`lo veo fuera de línea al cerrar (${Date.now() - left} ms)`, gone);
  }

  console.log('\nAjuste de Realtime');
  const open = await join(newClient().channel(`check-public-${crypto.randomUUID()}`));
  console.log(
    open
      ? 'AVISO  el proyecto admite canales públicos: apaga "Allow public access" (Realtime > Settings)'
      : '  ok   los canales públicos están apagados',
  );
}

try {
  await run();
  await checkApp();
  await checkMatchChannel();
} finally {
  for (const client of clients) {
    await client.removeAllChannels();
  }
  for (const id of createdIds) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) console.error('No se pudo borrar el usuario de prueba', id, error.message);
  }
  console.log(`\nUsuarios de prueba borrados: ${createdIds.length}`);
}

console.log(failures ? `${failures} comprobaciones fallaron` : 'Todo en orden');
process.exit(failures ? 1 : 0);
