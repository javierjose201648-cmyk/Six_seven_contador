import { describe, expect, it } from 'vitest';
import { ABSENT_RESET_MS } from '../../src/config';
import { autoResetInMs, INITIAL_SESSION, resetCount, stepSession } from '../../src/core/session';
import type { SessionState } from '../../src/core/session';
import type { Frame } from '../../src/core/types';
import { sixSevenFrames, withVisibility } from './synthetic';

const FRAME_MS = 1000 / 30;

function run(frames: readonly Frame[], from: SessionState = INITIAL_SESSION) {
  let state = from;
  let autoResets = 0;
  for (const frame of frames) {
    const step = stepSession(state, frame.persons[0] ?? null, frame.t);
    state = step.state;
    if (step.autoReset) autoResets++;
  }
  return { state, autoResets };
}

/** Nobody in front of the camera, from `start` for `durationMs`. */
function nobody(start: number, durationMs: number): Frame[] {
  const frames: Frame[] = [];
  for (let t = start; t < start + durationMs; t += FRAME_MS) frames.push({ t, persons: [] });
  return frames;
}

const tenCycles = sixSevenFrames({ cycles: 10, cyclesPerSecond: 2 });
const end = tenCycles[tenCycles.length - 1]!.t + FRAME_MS;

describe('session: counter reset (D19)', () => {
  it('counts the six sevens of the person in front of the camera', () => {
    expect(run(tenCycles).state.player.cycle.count).toBe(10);
  });

  it('leaving for less than ABSENT_RESET_MS keeps the count', () => {
    const back = sixSevenFrames({ cycles: 5, cyclesPerSecond: 2, start: end + ABSENT_RESET_MS - 200 + 1000 });
    const frames = [...tenCycles, ...nobody(end, ABSENT_RESET_MS - 200), ...back];
    const { state, autoResets } = run(frames);
    expect(autoResets).toBe(0);
    expect(state.player.cycle.count).toBe(15);
  });

  it(`nobody for ${ABSENT_RESET_MS} ms puts the counter back to 0, once`, () => {
    const { state, autoResets } = run([...tenCycles, ...nobody(end, ABSENT_RESET_MS + 2000)]);
    expect(autoResets).toBe(1);
    expect(state.player.cycle).toMatchObject({ count: 0, phase: null });
  });

  it('the next person starts from 0', () => {
    const later = end + ABSENT_RESET_MS + 1000;
    const next = sixSevenFrames({ cycles: 4, cyclesPerSecond: 2, start: later + 1000 });
    const { state } = run([...tenCycles, ...nobody(end, ABSENT_RESET_MS + 1000), ...next]);
    expect(state.player.cycle.count).toBe(4);
  });

  it('a person who does not meet the requirements is someone: no automatic reset', () => {
    const turned = nobody(end, ABSENT_RESET_MS + 2000).map((f) => ({
      t: f.t,
      persons: [withVisibility(tenCycles[0]!.persons[0]!, 0.1, ['nose'])],
    }));
    const { state, autoResets } = run([...tenCycles, ...turned]);
    expect(autoResets).toBe(0);
    expect(state.player.cycle.count).toBe(10);
  });

  it('keeps the count for good when the automatic reset is off (a match)', () => {
    let state = run(tenCycles).state;
    for (const { t, persons } of nobody(end, ABSENT_RESET_MS * 2)) {
      const step = stepSession(state, persons[0] ?? null, t, { autoReset: false });
      expect(step.autoReset).toBe(false);
      state = step.state;
    }
    expect(state.player.cycle.count).toBe(10);
  });

  it('autoResetInMs counts down only while someone has a count and nobody is there', () => {
    const counted = run(tenCycles).state;
    expect(autoResetInMs(counted, end)).toBeNull();
    const away = run(nobody(end, 2000), counted).state;
    expect(autoResetInMs(away, end + 2000)).toBeCloseTo(ABSENT_RESET_MS - 2000, -2);
    expect(autoResetInMs(INITIAL_SESSION, 0)).toBeNull();
  });

  it('the reset key puts the counter at 0 and the player keeps counting without waiting', () => {
    const counted = run(tenCycles).state;
    const reset = resetCount(counted);
    expect(reset.player.cycle.count).toBe(0);
    expect(reset.player.eligibility.eligible).toBe(true);
    const more = sixSevenFrames({ cycles: 3, cyclesPerSecond: 2, start: end + 1000 }).filter((f) => f.t >= end + 1000);
    expect(run(more, reset).state.player.cycle.count).toBe(3);
  });
});
