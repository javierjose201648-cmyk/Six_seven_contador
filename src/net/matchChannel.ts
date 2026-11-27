/** `match:<id>`: the opponent's live count and whether they are still there. Only for display. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { matchChannel, matchNoticeSchema, NOTICE_EVENT } from '../../shared/protocol';

export interface MatchChannelHandlers {
  onScore(userId: string, count: number): void;
  /** Who is in the channel right now. */
  onPresence(userIds: ReadonlySet<string>): void;
}

export interface MatchChannel {
  sendScore(count: number): void;
  close(): Promise<void>;
}

/** `client` already carries the session (net/realtime.ts joined the other channels with it). */
export function joinMatchChannel(
  client: SupabaseClient,
  matchId: string,
  userId: string,
  handlers: MatchChannelHandlers,
): MatchChannel {
  let joined = false;
  let closed = false;
  const channel = client.channel(matchChannel(matchId), {
    config: { private: true, presence: { key: userId } },
  });
  channel
    .on('broadcast', { event: NOTICE_EVENT }, ({ payload }) => {
      const notice = matchNoticeSchema.safeParse(payload);
      if (!closed && notice.success) handlers.onScore(notice.data.userId, notice.data.count);
    })
    .on('presence', { event: 'sync' }, () => {
      if (!closed) handlers.onPresence(new Set(Object.keys(channel.presenceState())));
    })
    .subscribe((status, error) => {
      if (closed) return;
      joined = status === 'SUBSCRIBED';
      if (joined) void channel.track({ userId });
      else if (error) console.warn(channel.topic, status, error.message);
    });

  return {
    sendScore(count) {
      if (!joined || closed) return;
      void channel.send({
        type: 'broadcast',
        event: NOTICE_EVENT,
        payload: { type: 'score', userId, count },
      });
    },
    async close() {
      closed = true;
      await client.removeChannel(channel);
    },
  };
}
