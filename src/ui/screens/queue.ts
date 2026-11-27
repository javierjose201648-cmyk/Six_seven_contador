/** "Buscando rival…" (Plan 07 §8). A match found takes the router to the battle. */
import { refreshAccount } from '../../app/account';
import { startQueue } from '../../app/queueController';
import { QUEUE_CLOCK_MS, QUEUE_LONG_WAIT_MS } from '../../config';
import { api, ClientError } from '../../net/api';
import { serverNow } from '../../net/clock';
import { formatWait } from '../battleText';
import { button, el, link } from '../dom';
import { PATHS } from '../routes';
import { errorText, STRINGS } from '../strings';
import type { Screen } from './types';

export const queueScreen: Screen = (root, { store, navigate }) => {
  // The camera is checked before waiting for anybody (Plan 05).
  if (!store.get().cameraChecked) {
    location.replace(PATHS.cameraThenQueue);
    return;
  }

  const spinner = el('div', { class: 'spinner', 'aria-hidden': 'true' });
  const title = el('h1', {}, [STRINGS.searching]);
  const time = el('p', { class: 'score' }, [formatWait(0)]);
  const hint = el('p', { class: 'note' });
  const error = el('p', { class: 'error', role: 'alert' });
  root.append(
    el('main', { class: 'card center' }, [
      spinner,
      title,
      time,
      hint,
      error,
      // Leaving the screen, by any way, gives up the place.
      button(STRINGS.cancel, () => navigate(PATHS.home)),
    ]),
  );

  // After waiting a while, a friend may be quicker. Leaving for them gives up the place.
  const invite = link(STRINGS.inviteFriend, PATHS.friends);
  invite.hidden = true;
  error.after(invite);
  store.set({ inQueue: true });

  let since: number | null = null;
  const clock = setInterval(() => {
    if (since === null) return;
    const waited = serverNow() - since;
    time.textContent = formatWait(waited);
    const long = waited >= QUEUE_LONG_WAIT_MS;
    hint.textContent = long ? STRINGS.fewPlayers : '';
    invite.hidden = !long;
  }, QUEUE_CLOCK_MS);

  const queue = startQueue({
    api,
    onWaiting(from) {
      since = from;
      error.textContent = '';
    },
    onMatched: (matchId) => store.set({ activeMatchId: matchId }),
    onError(failure) {
      console.warn(failure);
      const waitingFriend = failure instanceof ClientError && failure.code === 'invite_pending';
      error.textContent = waitingFriend ? errorText('invite_pending') : STRINGS.queueRetrying;
      if (failure instanceof ClientError && failure.code === 'unauthorized') {
        void refreshAccount(store);
      }
    },
  });

  let replaced = false;
  const giveUpToNewerTab = (): void => {
    if (replaced || store.get().realtime !== 'replaced') return;
    replaced = true;
    queue.stop(true);
    clearInterval(clock);
    title.textContent = STRINGS.otherTab;
    spinner.remove();
    time.remove();
  };

  let synced = store.get().syncCount;
  const unsubscribe = store.subscribe(({ syncCount }) => {
    giveUpToNewerTab();
    if (syncCount === synced) return;
    synced = syncCount;
    queue.check();
  });
  giveUpToNewerTab();

  const listeners = new AbortController();
  window.addEventListener(
    'pagehide',
    () => {
      if (!replaced) api.leaveQueueOnClose();
    },
    { signal: listeners.signal },
  );

  return () => {
    unsubscribe();
    listeners.abort();
    clearInterval(clock);
    queue.stop(store.get().activeMatchId === null);
    store.set({ inQueue: false });
  };
};
