/**
 * The channel rules of 0003_realtime.sql, evaluated by PGlite over the stand-in of testApp.ts. This
 * checks the SQL logic; that Supabase applies it is checked by scripts/check-realtime.ts.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from './testApp';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

let t: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => {
  await t.pg.close();
});

/** Runs as the signed-in user ME joining `topic`, and leaves no trace. */
async function asMe<T>(topic: string, work: () => Promise<T>): Promise<T> {
  await t.pg.exec('begin');
  try {
    await t.pg.query(`select set_config('request.jwt.claim.sub', $1, true)`, [ME]);
    await t.pg.query(`select set_config('realtime.topic', $1, true)`, [topic]);
    await t.pg.exec('set local role authenticated');
    return await work();
  } finally {
    await t.pg.exec('rollback');
  }
}

async function canListen(topic: string, extension: string): Promise<boolean> {
  await t.pg.query('insert into realtime.messages (topic, extension) values ($1, $2)', [
    topic,
    extension,
  ]);
  const rows = await asMe(topic, () =>
    t.pg.query('select 1 from realtime.messages where topic = $1 and extension = $2', [
      topic,
      extension,
    ]),
  );
  await t.pg.exec('delete from realtime.messages');
  return rows.rows.length > 0;
}

async function canWrite(topic: string, extension: string): Promise<boolean> {
  return asMe(topic, () =>
    t.pg.query('insert into realtime.messages (topic, extension) values ($1, $2)', [
      topic,
      extension,
    ]),
  ).then(
    () => true,
    (error: Error) => {
      if (!/row-level security/.test(error.message)) throw error;
      return false;
    },
  );
}

describe('user:<id>', () => {
  it('is heard only by its owner and written by no browser', async () => {
    expect(await canListen(`user:${ME}`, 'broadcast')).toBe(true);
    expect(await canListen(`user:${OTHER}`, 'broadcast')).toBe(false);
    expect(await canWrite(`user:${ME}`, 'broadcast')).toBe(false);
    expect(await canWrite(`user:${OTHER}`, 'broadcast')).toBe(false);
    expect(await canWrite(`user:${OTHER}`, 'presence')).toBe(false);
  });
});

describe('lobby', () => {
  it('lets a signed-in user listen and announce presence, not broadcast', async () => {
    expect(await canListen('lobby', 'presence')).toBe(true);
    expect(await canWrite('lobby', 'presence')).toBe(true);
    expect(await canWrite('lobby', 'broadcast')).toBe(false);
  });
});

describe('match:<id> and other topics', () => {
  it('are closed while there are no matches (phase 6)', async () => {
    for (const topic of [`match:${OTHER}`, 'cualquier-otro']) {
      expect(await canListen(topic, 'broadcast')).toBe(false);
      expect(await canWrite(topic, 'broadcast')).toBe(false);
      expect(await canWrite(topic, 'presence')).toBe(false);
    }
  });
});
