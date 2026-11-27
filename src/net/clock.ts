/** The server's clock as seen from this laptop (Plan 03). */
import { bestClockOffset } from '../../shared/clockSync';
import type { ClockSample } from '../../shared/clockSync';
import { timeResponseSchema } from '../../shared/protocol';
import { API_TIMEOUT_MS, CLOCK_SYNC_SAMPLES } from '../config';

let offset = 0;

/** Same timeline as the camera frames; does not jump when Windows adjusts the time. */
const localNow = (): number => performance.timeOrigin + performance.now();

export const serverNow = (): number => localNow() + offset;

/** A server time in the timeline of the camera frames (`performance.now()`). */
export const toFrameTime = (serverTime: number): number =>
  serverTime - offset - performance.timeOrigin;

async function takeSample(): Promise<ClockSample> {
  // A bare fetch: reading the session first would lengthen only one half of the round trip.
  const sentAt = localNow();
  const response = await fetch('/api/time', {
    cache: 'no-store',
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  });
  const { serverTime } = timeResponseSchema.parse(await response.json());
  return { sentAt, receivedAt: localNow(), serverTime };
}

export async function syncClock(): Promise<void> {
  const samples: ClockSample[] = [];
  for (let i = 0; i < CLOCK_SYNC_SAMPLES; i++) samples.push(await takeSample());
  const best = bestClockOffset(samples);
  if (!best) return;
  offset = best.offset;
  console.info(
    `Reloj: desfase ${Math.round(best.offset)} ms, ida y vuelta ${Math.round(best.rtt)} ms. ` +
      `El reloj de Windows va ${Math.round(Date.now() - serverNow())} ms por delante del servidor.`,
  );
}
