/** Green when the user has the game open, grey otherwise, always with its text. */
import type { Store } from '../../app/store';
import { el } from '../dom';
import { STRINGS } from '../strings';

export function presenceDot(store: Store, userId: string) {
  const element = el('p', { class: 'presence' });
  const render = (): void => {
    const online = store.get().onlineIds.has(userId);
    element.classList.toggle('on', online);
    element.textContent = online ? STRINGS.online : STRINGS.offline;
  };
  render();
  return { element, release: store.subscribe(render) };
}
