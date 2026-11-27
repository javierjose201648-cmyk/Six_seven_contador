/**
 * Green when the user has the game open, grey otherwise, always with its text. Only friends (and
 * myself) are shown; for anybody else it stays hidden.
 */
import { visiblePresence } from '../../../shared/presence';
import type { Store } from '../../app/store';
import { el } from '../dom';
import { PRESENCE_TEXTS } from '../friendsText';

export function presenceDot(store: Store, userId: string) {
  const element = el('p', { class: 'presence' });
  const render = (): void => {
    const { onlineUsers, friends, user } = store.get();
    const ids = new Set(friends.map((friend) => friend.id));
    const status = visiblePresence(onlineUsers, userId, user?.id ?? '', ids);
    element.hidden = status === null;
    element.classList.toggle('on', status !== null && status !== 'offline');
    element.textContent = status ? PRESENCE_TEXTS[status] : '';
  };
  render();
  return { element, release: store.subscribe(render) };
}
