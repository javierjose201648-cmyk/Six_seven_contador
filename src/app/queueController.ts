/** One visit to the random queue: join, keep saying "still waiting" and leave. */
import type { QueueResponse } from '../../shared/protocol';
import { QUEUE_HEARTBEAT_MS } from '../config';

export interface QueueApi {
  joinQueue(): Promise<QueueResponse>;
  queueHeartbeat(): Promise<QueueResponse>;
  leaveQueue(): Promise<QueueResponse>;
}

export interface QueueOptions {
  api: QueueApi;
  /** `since` is on the server clock. */
  onWaiting(since: number): void;
  onMatched(matchId: string): void;
  onError(error: unknown): void;
}

export interface QueueVisit {
  /** Asks now instead of at the next beat. */
  check(): void;
  /** `leave`: also give up the place in the line. */
  stop(leave: boolean): void;
}

/**
 * Requests go one at a time, across visits too: a join still on its way must not arrive after the
 * leave that follows it.
 */
let line: Promise<void> = Promise.resolve();

export function startQueue({ api, onWaiting, onMatched, onError }: QueueOptions): QueueVisit {
  let joined = false;
  let pending = false;
  let stopped = false;

  const check = (): void => {
    if (stopped || pending) return;
    pending = true;
    line = line.then(async () => {
      try {
        if (stopped) return;
        let response = await (joined ? api.queueHeartbeat() : api.joinQueue());
        // Dropped from the line (this tab slept too long): take a place again.
        if (!stopped && 'waiting' in response && !response.waiting) {
          response = await api.joinQueue();
        }
        if (stopped) return;
        if ('matched' in response) {
          onMatched(response.matched.id);
        } else if (response.waiting) {
          joined = true;
          onWaiting(response.waiting.since);
        }
      } catch (error) {
        if (!stopped) onError(error);
      } finally {
        pending = false;
      }
    });
  };

  const timer = setInterval(check, QUEUE_HEARTBEAT_MS);
  check();

  return {
    check,
    stop(leave) {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      if (!leave) return;
      line = line.then(async () => {
        try {
          const response = await api.leaveQueue();
          // Paired before the leave arrived: there is a match to play.
          if ('matched' in response) onMatched(response.matched.id);
        } catch (error) {
          // Without heartbeats the place expires by itself.
          console.warn(error);
        }
      });
    },
  };
}
