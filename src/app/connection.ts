/** What the connection banner has to say. Pure. */

/** off: signed out. lost: was trying or connected and the channels are down. */
export type RealtimeState = 'off' | 'connecting' | 'connected' | 'lost' | 'replaced';

export type ConnectionNotice = 'offline' | 'replaced' | null;

export function connectionNotice(
  browserOnline: boolean,
  realtime: RealtimeState,
): ConnectionNotice {
  if (realtime === 'replaced') return 'replaced';
  // The first `connecting` says nothing, so that the banner does not flash on every visit.
  return !browserOnline || realtime === 'lost' ? 'offline' : null;
}
