import { describe, expect, it } from 'vitest';
import { bestClockOffset } from '../../shared/clockSync';
import type { ClockSample } from '../../shared/clockSync';

/** A request over a simulated network, with the local clock `skew` ms ahead of the server. */
function sample(skew: number, up: number, down: number, serverSentAt = 1_000_000): ClockSample {
  const sentAt = serverSentAt + skew;
  return { sentAt, receivedAt: sentAt + up + down, serverTime: serverSentAt + up };
}

describe('bestClockOffset', () => {
  it('finds a laptop clock one minute ahead or behind', () => {
    for (const skew of [60_000, -60_000]) {
      const samples = [sample(skew, 40, 40), sample(skew, 40, 40)];
      expect(bestClockOffset(samples)).toEqual({ offset: -skew, rtt: 80 });
    }
  });

  it('uses the sample with the shortest round trip', () => {
    const samples = [
      sample(60_000, 10, 10),
      sample(60_000, 400, 20),
      sample(60_000, 30, 20),
      sample(60_000, 20, 300),
    ];
    const best = bestClockOffset(samples);
    expect(best?.rtt).toBe(50);
    // Uneven network: still well inside the ±50 ms of the acceptance criterion.
    expect(Math.abs((best?.offset ?? 0) + 60_000)).toBeLessThanOrEqual(5);
  });

  it('drops the first sample, which may include a cold start', () => {
    // A cold start delays the way up only, so it would shift the offset by half of it.
    const samples = [sample(0, 5, 0), sample(0, 40, 40)];
    expect(bestClockOffset(samples)).toEqual({ offset: 0, rtt: 80 });
  });

  it('uses a lone sample and answers null without any', () => {
    expect(bestClockOffset([sample(1_000, 20, 20)])).toEqual({ offset: -1_000, rtt: 40 });
    expect(bestClockOffset([])).toBeNull();
  });
});
