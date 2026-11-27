import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startQueue } from '../../src/app/queueController';
import type { QueueApi } from '../../src/app/queueController';
import { QUEUE_HEARTBEAT_MS } from '../../src/config';
import type { QueueResponse } from '../../shared/protocol';

const waiting: QueueResponse = { waiting: { since: 10 } };
const out: QueueResponse = { waiting: null };
const matched: QueueResponse = { matched: { id: 'm1' } };

function fakeApi() {
  const calls: string[] = [];
  const answers = { join: waiting, heartbeat: waiting, leave: out };
  const api: QueueApi = {
    joinQueue: async () => (calls.push('join'), answers.join),
    queueHeartbeat: async () => (calls.push('heartbeat'), answers.heartbeat),
    leaveQueue: async () => (calls.push('leave'), answers.leave),
  };
  return { api, calls, answers };
}

const listeners = () => ({ onWaiting: vi.fn(), onMatched: vi.fn(), onError: vi.fn() });
const flush = () => vi.advanceTimersByTimeAsync(0);
const beat = () => vi.advanceTimersByTimeAsync(QUEUE_HEARTBEAT_MS);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('startQueue', () => {
  it('joins once and then only beats', async () => {
    const { api, calls } = fakeApi();
    const heard = listeners();
    const visit = startQueue({ api, ...heard });
    await flush();
    await beat();
    expect(calls).toEqual(['join', 'heartbeat']);
    expect(heard.onWaiting).toHaveBeenLastCalledWith(10);
    visit.stop(false);
  });

  it('reports the match a heartbeat brings', async () => {
    const { api, answers } = fakeApi();
    const heard = listeners();
    const visit = startQueue({ api, ...heard });
    await flush();
    answers.heartbeat = matched;
    await beat();
    expect(heard.onMatched).toHaveBeenCalledWith('m1');
    visit.stop(false);
  });

  it('joins again when the server no longer has it', async () => {
    const { api, calls, answers } = fakeApi();
    const visit = startQueue({ api, ...listeners() });
    await flush();
    answers.heartbeat = out;
    await beat();
    expect(calls).toEqual(['join', 'heartbeat', 'join']);
    visit.stop(false);
  });

  it('keeps trying after a failure', async () => {
    const { api, calls } = fakeApi();
    const join = api.joinQueue;
    let fail = true;
    api.joinQueue = async () => {
      if (fail) {
        fail = false;
        throw new Error('offline');
      }
      return join();
    };
    const heard = listeners();
    const visit = startQueue({ api, ...heard });
    await flush();
    expect(heard.onError).toHaveBeenCalled();
    await beat();
    expect(calls).toEqual(['join']);
    visit.stop(false);
  });

  it('sends the leave after a join still on its way, and nothing after it', async () => {
    const { api, calls } = fakeApi();
    let answer!: (response: QueueResponse) => void;
    api.joinQueue = () => {
      calls.push('join');
      return new Promise((resolve) => (answer = resolve));
    };
    const heard = listeners();
    const visit = startQueue({ api, ...heard });
    await flush();
    visit.stop(true);
    await flush();
    expect(calls).toEqual(['join']);
    answer(waiting);
    await flush();
    await beat();
    expect(calls).toEqual(['join', 'leave']);
    expect(heard.onWaiting).not.toHaveBeenCalled();
  });

  it('still hands over a match made before the leave arrived', async () => {
    const { api, answers } = fakeApi();
    answers.leave = matched;
    const heard = listeners();
    const visit = startQueue({ api, ...heard });
    await flush();
    visit.stop(true);
    await flush();
    expect(heard.onMatched).toHaveBeenCalledWith('m1');
  });
});
