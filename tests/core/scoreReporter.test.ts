import { describe, expect, it } from 'vitest';
import { FINAL_SEND_DELAY_MS } from '../../src/config';
import { newReporter, stepReporter } from '../../src/core/scoreReporter';
import type { ReporterStep } from '../../src/core/scoreReporter';

const window = { startsAt: 1000, endsAt: 61_000 };

/** Calls the reporter every 100 ms and collects what it sends. */
function run(from: number, to: number, countAt: (t: number) => number, finalReceived = false) {
  let state = newReporter();
  const sent: (ReporterStep & { t: number })[] = [];
  for (let t = from; t <= to; t += 100) {
    const step = stepReporter(state, { count: countAt(t), t, window, finalReceived });
    state = step.state;
    sent.push({ ...step, t });
  }
  return sent;
}

describe('stepReporter', () => {
  it('sends nothing before the start', () => {
    const sent = run(0, 900, () => 3);
    expect(sent.some((s) => s.live ?? s.official ?? s.final)).toBe(false);
  });

  it('reports once per second even without changes, with a growing seq', () => {
    const sent = run(1000, 4000, () => 0).flatMap((s) => (s.official ? [s.official.seq] : []));
    expect(sent).toEqual([1, 2, 3, 4]);
  });

  it('sends the live count every 500 ms only when it changed', () => {
    const sent = run(1000, 3000, (t) => Math.floor(t / 100));
    expect(sent.filter((s) => s.live !== undefined).map((s) => s.t)).toEqual([
      1000, 1500, 2000, 2500, 3000,
    ]);
    expect(run(1000, 3000, () => 7).filter((s) => s.live !== undefined)).toHaveLength(1);
  });

  it('sends the final after the end and repeats it until it is received', () => {
    const finals = run(60_000, 63_500, () => 9).flatMap((s) =>
      s.final === undefined ? [] : [s.t],
    );
    expect(finals).toEqual([61_000 + FINAL_SEND_DELAY_MS, 62_200, 63_200]);
    const received = run(60_000, 63_500, () => 9, true);
    expect(received.some((s) => s.final !== undefined)).toBe(false);
    expect(received.filter((s) => s.official && s.t >= window.endsAt)).toHaveLength(0);
  });

  it('continues the sequence after a reload', () => {
    const step = stepReporter(newReporter(41), {
      count: 5,
      t: 2000,
      window,
      finalReceived: false,
    });
    expect(step.official).toEqual({ count: 5, seq: 42 });
  });
});
