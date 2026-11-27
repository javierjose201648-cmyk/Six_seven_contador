/** "Sin conexión. Reconectando…" over every online screen. Práctica does not need it. */
import { connectionNotice } from '../../app/connection';
import type { Store } from '../../app/store';
import { el } from '../dom';
import { parseRoute } from '../routes';
import { STRINGS } from '../strings';

export function mountConnectionBanner(parent: HTMLElement, store: Store): void {
  const banner = el('div', { class: 'banner', role: 'status' });
  parent.append(banner);
  const render = (): void => {
    const { browserOnline, realtime } = store.get();
    const practice = parseRoute(location.hash).name === 'practice';
    const notice = practice ? null : connectionNotice(browserOnline, realtime);
    const text =
      notice === 'offline' ? STRINGS.reconnecting : notice === 'replaced' ? STRINGS.otherTab : '';
    // Rewriting the same text would make screen readers repeat it.
    if (banner.textContent !== text) banner.textContent = text;
  };
  store.subscribe(render);
  window.addEventListener('hashchange', render);
  render();
}
