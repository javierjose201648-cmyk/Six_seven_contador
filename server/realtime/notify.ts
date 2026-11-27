/**
 * Sends the API's notices through Supabase Realtime over HTTP, with the secret key. A notice is only
 * a hint: the truth is in the database, so a failed send is logged and never breaks the request.
 */
import { matchChannel, NOTICE_EVENT, userChannel } from '../../shared/protocol.js';
import type { MatchNotice, UserNotice } from '../../shared/protocol.js';
import { NOTIFY_TIMEOUT_MS } from '../config.js';

export interface Notifier {
  toUser(userId: string, notice: UserNotice): Promise<void>;
  toMatch(matchId: string, notice: MatchNotice): Promise<void>;
}

export function createNotifier(
  supabaseUrl: string,
  serviceRoleKey: string,
  send: typeof fetch = fetch,
): Notifier {
  const endpoint = new URL('/realtime/v1/api/broadcast', supabaseUrl);

  async function broadcast(topic: string, payload: UserNotice | MatchNotice): Promise<void> {
    try {
      const response = await send(endpoint, {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages: [{ topic, event: NOTICE_EVENT, payload, private: true }],
        }),
        signal: AbortSignal.timeout(NOTIFY_TIMEOUT_MS),
      });
      if (!response.ok) console.error('notify failed', response.status, await response.text());
    } catch (error) {
      console.error('notify failed', error);
    }
  }

  return {
    toUser: (userId, notice) => broadcast(userChannel(userId), notice),
    toMatch: (matchId, notice) => broadcast(matchChannel(matchId), notice),
  };
}
