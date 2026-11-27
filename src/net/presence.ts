/** My presence in `lobby` and everybody else's (Plan 03). */
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { parsePresence } from '../../shared/presence';
import { LOBBY_CHANNEL } from '../../shared/protocol';
import type { LobbyPresence } from '../../shared/protocol';

export function lobbyChannel(
  client: SupabaseClient,
  me: LobbyPresence,
  onPresence: (entries: LobbyPresence[]) => void,
): RealtimeChannel {
  const channel = client.channel(LOBBY_CHANNEL, {
    config: { private: true, presence: { key: me.userId } },
  });
  return channel.on('presence', { event: 'sync' }, () => {
    onPresence(parsePresence(channel.presenceState()));
  });
}
