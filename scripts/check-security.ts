/**
 * Security review against the real DEVELOPMENT project (Plan 08): what anyone holding the public
 * key can do. Creates two test users and a match between them, and deletes it all.
 *
 *   npm run check:security        (reads .env.local; apply the migrations first)
 */
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { eq, sql } from 'drizzle-orm';
import { createDb } from '../server/db/client';
import { toColumns } from '../server/db/matchesRepo';
import { matches, profiles } from '../server/db/schema';
import { newMatch } from '../shared/matchMachine';

const TABLES = [
  'profiles',
  'friend_requests',
  'friendships',
  'matches',
  'battle_invites',
  'queue_entries',
  'rate_limits',
];

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name} (.env.local)`);
  return value;
}

const url = required('VITE_SUPABASE_URL');
const publicKey = required('VITE_SUPABASE_ANON_KEY');
const noSession = { auth: { autoRefreshToken: false, persistSession: false } };
const admin = createClient(url, required('SUPABASE_SERVICE_ROLE_KEY'), noSession);
const db = createDb(required('DATABASE_URL'));

let failures = 0;
function check(description: string, ok: boolean): void {
  if (!ok) failures++;
  console.log(`${ok ? '  ok ' : 'FALLA'}  ${description}`);
}

const createdIds: string[] = [];
let matchId: string | null = null;

const testEmail = () => `check_${crypto.randomUUID().slice(0, 8)}@users.contador67.invalid`;

async function createPlayer(): Promise<{ id: string; client: SupabaseClient }> {
  const email = testEmail();
  const password = crypto.randomUUID();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw error ?? new Error('No se pudo crear el usuario de prueba');
  const id = data.user.id;
  createdIds.push(id);
  const username = `check_${id.slice(0, 8)}`;
  await db.insert(profiles).values({ id, username, usernameLower: username });
  const client = createClient(url, publicKey, noSession);
  const signed = await client.auth.signInWithPassword({ email, password });
  if (signed.error) throw signed.error;
  return { id, client };
}

/** Accounts are only created by the API, which checks the name and the limit. */
async function checkSignUp(): Promise<void> {
  console.log('\nRegistro directo en Supabase');
  const client = createClient(url, publicKey, noSession);
  const { data, error } = await client.auth.signUp({
    email: testEmail(),
    password: crypto.randomUUID(),
  });
  if (data.user) createdIds.push(data.user.id);
  check(
    'con la clave pública no se pueden crear cuentas (Authentication > "Allow new users to sign up" apagado)',
    error !== null && !data.user,
  );
}

async function checkTables(): Promise<void> {
  console.log('\nTablas');
  const open = await db.execute(sql`
    select relname from pg_class
    where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity`);
  check('todas las tablas de public tienen RLS', open.length === 0);
  const policies = await db.execute(sql`select 1 from pg_policies where schemaname = 'public'`);
  check('ninguna política deja pasar al navegador', policies.length === 0);

  const [ana] = [await createPlayer()];
  const beto = await createPlayer();
  const [match] = await db
    .insert(matches)
    .values({
      mode: 'random',
      player1Id: ana.id,
      player2Id: beto.id,
      ...toColumns(newMatch(Date.now())),
      status: 'cancelled',
    })
    .returning();
  matchId = match!.id;

  const anonymous = createClient(url, publicKey, noSession);
  for (const [who, client] of [
    ['sin sesión', anonymous],
    ['con sesión', ana.client],
  ] as const) {
    const readable: string[] = [];
    const writable: string[] = [];
    for (const table of TABLES) {
      const read = await client.from(table).select('*').limit(1);
      if (read.data?.length) readable.push(table);
      // An empty row: refused by RLS before any column is looked at.
      const write = await client.from(table).insert({});
      if (write.error?.code !== '42501') writable.push(`${table} (${write.error?.code})`);
    }
    check(`${who} no se lee ninguna tabla ${readable.join(', ')}`, readable.length === 0);
    check(`${who} no se inserta en ninguna ${writable.join(', ')}`, writable.length === 0);
  }

  await ana.client.from('profiles').update({ wins: 999 }).eq('id', ana.id);
  await ana.client.from('matches').update({ player1_score: 999 }).eq('id', matchId);
  await ana.client.from('profiles').delete().eq('id', beto.id);
  const [mine] = await db.select().from(profiles).where(eq(profiles.id, ana.id));
  const [theirs] = await db.select().from(profiles).where(eq(profiles.id, beto.id));
  const [after] = await db.select().from(matches).where(eq(matches.id, matchId));
  check('no puedo subirme las victorias', mine?.wins === 0);
  check('no puedo cambiar el conteo de una partida', after?.player1Score === 0);
  check('no puedo borrar el perfil de otro', theirs !== undefined);

  console.log('\nBorrar una cuenta');
  const { error } = await admin.auth.admin.deleteUser(ana.id);
  const [kept] = await db.select().from(matches).where(eq(matches.id, matchId));
  const gone = await db.select().from(profiles).where(eq(profiles.id, ana.id));
  check('borrar el usuario de Auth borra su perfil', !error && gone.length === 0);
  check(
    'la partida del rival se queda, con el asiento vacío (0007_hardening.sql)',
    kept?.player1Id === null && kept.player2Id === beto.id,
  );
  if (!error) createdIds.splice(createdIds.indexOf(ana.id), 1);
}

try {
  await checkSignUp();
  await checkTables();
} finally {
  if (matchId) await db.delete(matches).where(eq(matches.id, matchId));
  for (const id of createdIds) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) console.error('No se pudo borrar el usuario de prueba', id, error.message);
  }
}

console.log(failures ? `\n${failures} comprobaciones fallaron` : '\nTodo en orden');
process.exit(failures ? 1 : 0);
