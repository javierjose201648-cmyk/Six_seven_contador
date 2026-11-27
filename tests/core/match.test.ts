import { describe, expect, it } from 'vitest';
import { ABSENT_RESET_MS, GO_MS } from '../../src/config';
import { matchPhase, newMatchCounter, shouldCount, stepMatchFrame } from '../../src/core/match';
import type { MatchCounter, MatchWindow } from '../../src/core/match';
import { primaryPerson } from '../../src/core/primaryPerson';
import type { Frame } from '../../src/core/types';
import { countFrames, loadFixtures } from './replay';

const window: MatchWindow = { startsAt: 10_000, endsAt: 70_000 };

describe('matchPhase', () => {
  const kind = (t: number) => matchPhase(window, t);

  it('walks from the wait to the end', () => {
    expect(matchPhase(null, 0)).toEqual({ kind: 'waitingReady' });
    expect(kind(6999)).toEqual({ kind: 'getReady' });
    expect(kind(7000)).toEqual({ kind: 'countdown', secondsLeft: 3 });
    expect(kind(8000)).toEqual({ kind: 'countdown', secondsLeft: 2 });
    expect(kind(9999)).toEqual({ kind: 'countdown', secondsLeft: 1 });
    expect(kind(10_000)).toEqual({ kind: 'go', msLeft: 60_000 });
    expect(kind(10_000 + GO_MS)).toEqual({ kind: 'playing', msLeft: 60_000 - GO_MS });
    expect(kind(69_999)).toEqual({ kind: 'playing', msLeft: 1 });
    expect(kind(70_000)).toEqual({ kind: 'collecting' });
  });

  it('counts from startsAt up to, not including, endsAt', () => {
    expect(shouldCount(window, 9999)).toBe(false);
    expect(shouldCount(window, 10_000)).toBe(true);
    expect(shouldCount(window, 69_999)).toBe(true);
    expect(shouldCount(window, 70_000)).toBe(false);
  });
});

function run(frames: readonly Frame[], matchWindow: MatchWindow | null, base = 0): MatchCounter {
  let counter = newMatchCounter(base);
  for (const frame of frames) {
    const person = primaryPerson(frame.persons);
    counter = stepMatchFrame(counter, person, frame.t, matchWindow).counter;
  }
  return counter;
}

const fixture = loadFixtures().find((f) => f.file === 'normal-1_20.json')!;
const { frames } = fixture.recording;
const first = frames[0]!.t;
const last = frames[frames.length - 1]!.t;
const whole = { startsAt: first, endsAt: last + 1 };
const total = countFrames(frames).count;

/** The frame on which each six seven was counted. */
const countedAt: number[] = [];
{
  let counter = newMatchCounter();
  for (const frame of frames) {
    const before = counter.count;
    counter = stepMatchFrame(counter, primaryPerson(frame.persons), frame.t, whole).counter;
    if (counter.count > before) countedAt.push(frame.t);
  }
}

describe('stepMatchFrame', () => {
  it('counts a recording inside a window like Práctica does', () => {
    expect(total).toBeGreaterThan(0);
    for (const { file, recording } of loadFixtures()) {
      const all = recording.frames;
      const matchWindow = { startsAt: all[0]!.t, endsAt: all[all.length - 1]!.t + 1 };
      expect(run(all, matchWindow).count, file).toBe(countFrames(all).count);
    }
  });

  it('keeps nothing from before the start', () => {
    const startsAt = countedAt[4]! + 1;
    const counter = run(frames, { startsAt, endsAt: last + 1 });
    expect(counter.count).toBeLessThanOrEqual(total - 5);
    expect(counter.count).toBeGreaterThanOrEqual(total - 6);
    expect(run(frames, null).count).toBe(0);
    expect(run(frames, { startsAt: last + 1000, endsAt: last + 2000 }).count).toBe(0);
  });

  it('does not count a cycle that ends after the time', () => {
    const tenth = countedAt[9]!;
    // The tenth one completes exactly at the end, and 100 ms after it.
    expect(run(frames, { startsAt: first, endsAt: tenth }).count).toBe(9);
    expect(run(frames, { startsAt: first, endsAt: tenth - 100 }).count).toBe(9);
    expect(run(frames, { startsAt: first, endsAt: tenth + 1 }).count).toBe(10);
  });

  it('keeps the count when the player is away longer than the Práctica reset', () => {
    const away = [1, 2].map((n) => ({ t: last + n * ABSENT_RESET_MS * 2, persons: [] }));
    const counter = run([...frames, ...away], { startsAt: first, endsAt: last + 100_000 });
    expect(counter.count).toBe(total);
    expect(counter.session.player.cycle.count).toBe(total);
  });

  it('goes on from what the server had after a reload', () => {
    expect(run(frames, whole, 12).count).toBe(12 + total);
    expect(run(frames, { startsAt: first - 1000, endsAt: first }, 12).count).toBe(12);
  });
});
