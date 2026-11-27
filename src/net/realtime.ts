/**
 * Joins my channels (one WebSocket for all) and validates what arrives. supabase-js reconnects and
 * rejoins by itself; `match:<id>` is joined by the battle (net/matchChannel.ts).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { NOTICE_EVENT, userChannel, userNoticeSchema } from '../../shared/protocol';
import type { LobbyPresence, UserNotice } from '../../shared/protocol';
import { lobbyChannel } from './presence';

export interface RealtimeHandlers {
  /** True once every channel is joined; false when one fails or drops. */
  onStatus(connected: boolean): void;
  onNotice(notice: UserNotice): void;
  onPresence(entries: LobbyPresence[]): void;
}

export interface RealtimeConnection {
  /** Tells everybody what I am doing now. */
  setStatus(status: LobbyPresence['status']): void;
  close(): Promise<void>;
}

/** `client` carries the session; scripts/check-realtime.ts passes its own. */
export async function connectRealtime(
  client: SupabaseClient,
  me: LobbyPresence,
  handlers: RealtimeHandlers,
): Promise<RealtimeConnection> {
  // Private channels are authorised with the session token: have it before joining.
  await client.realtime.setAuth();

  let closed = false;
  let announced = { ...me };
  const joined = new Set<string>();

  const personal = client
    .channel(userChannel(me.userId), { config: { private: true } })
    .on('broadcast', { event: NOTICE_EVENT }, ({ payload }) => {
      const notice = userNoticeSchema.safeParse(payload);
      if (!closed && notice.success) handlers.onNotice(notice.data);
    });
  const lobby = lobbyChannel(client, me, (entries) => {
    if (!closed) handlers.onPresence(entries);
  });

  const channels = [personal, lobby];
  for (const channel of channels) {
    channel.subscribe((status, error) => {
      if (closed) return;
      if (status === 'SUBSCRIBED') {
        joined.add(channel.topic);
        // Also after every rejoin: the server forgot my presence when I dropped.
        if (channel === lobby) void lobby.track(announced);
        if (joined.size === channels.length) handlers.onStatus(true);
      } else {
        joined.delete(channel.topic);
        if (error) console.warn(channel.topic, status, error.message);
        handlers.onStatus(false);
      }
    });
  }

  return {
    setStatus(status) {
      if (closed || status === announced.status) return;
      announced = { ...announced, status };
      if (joined.has(lobby.topic)) void lobby.track(announced);
    },
    async close() {
      closed = true;
      // The socket first: with a dead network, leaving each channel would wait for a timeout.
      await client.realtime.disconnect();
      await client.removeAllChannels();
    },
  };
}
