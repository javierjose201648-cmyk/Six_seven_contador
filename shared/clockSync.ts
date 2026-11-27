/** Server clock offset from a few request/response samples (Plan 03). Pure. */

export interface ClockSample {
  /** Local clock when the request left and when the answer arrived. */
  sentAt: number;
  receivedAt: number;
  /** Server clock written in the answer. */
  serverTime: number;
}

export interface ClockOffset {
  /** Server clock minus local clock, in ms. */
  offset: number;
  /** Round trip of the chosen sample: the error is at most half of it. */
  rtt: number;
}

export function sampleOffset({ sentAt, receivedAt, serverTime }: ClockSample): ClockOffset {
  const rtt = receivedAt - sentAt;
  // The server read its clock about half way through the round trip.
  return { offset: serverTime - (sentAt + rtt / 2), rtt };
}

/**
 * The offset of the sample with the shortest round trip. The first sample is dropped when there are
 * more, because it may include the function's cold start. Null without samples.
 */
export function bestClockOffset(samples: readonly ClockSample[]): ClockOffset | null {
  const usable = samples.length > 1 ? samples.slice(1) : samples;
  let best: ClockOffset | null = null;
  for (const sample of usable) {
    const candidate = sampleOffset(sample);
    if (!best || candidate.rtt < best.rtt) best = candidate;
  }
  return best;
}
