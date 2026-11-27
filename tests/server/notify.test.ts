import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNotifier } from '../../server/realtime/notify';

const ID = '11111111-1111-4111-8111-111111111111';
const URL_ = 'https://proyecto.supabase.co';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createNotifier', () => {
  it('broadcasts to the private channel of a user or a match', async () => {
    const send = vi.fn<typeof fetch>(async () => new Response(null, { status: 202 }));
    const notifier = createNotifier(URL_, 'secret', send);
    const notice = { type: 'match.opponentLeft', matchId: ID, frozenScore: 12 } as const;
    await notifier.toUser(ID, notice);
    await notifier.toMatch(ID, { type: 'score', userId: ID, count: 3 });

    const [url, init] = send.mock.calls[0]!;
    expect(String(url)).toBe(`${URL_}/realtime/v1/api/broadcast`);
    expect(init?.headers).toMatchObject({ apikey: 'secret' });
    expect(JSON.parse(String(init?.body))).toEqual({
      messages: [{ topic: `user:${ID}`, event: 'notice', payload: notice, private: true }],
    });
    expect(JSON.parse(String(send.mock.calls[1]![1]?.body)).messages[0].topic).toBe(`match:${ID}`);
  });

  it('logs a failure instead of breaking the request', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const rejected = vi.fn<typeof fetch>(async () => new Response('no', { status: 401 }));
    const broken = vi.fn<typeof fetch>(async () => {
      throw new Error('no network');
    });
    const score = { type: 'score', userId: ID, count: 1 } as const;
    await createNotifier(URL_, 'secret', rejected).toMatch(ID, score);
    await createNotifier(URL_, 'secret', broken).toMatch(ID, score);
    expect(log).toHaveBeenCalledTimes(2);
  });
});
