/** Short messages at the bottom of the screen that go away by themselves. */
import { TOAST_MS } from '../../config';
import { el } from '../dom';

export function mountToasts(parent: HTMLElement): (text: string) => void {
  const list = el('div', { class: 'toasts', role: 'status' });
  parent.append(list);
  return (text) => {
    const toast = el('p', {}, [text]);
    list.append(toast);
    setTimeout(() => toast.remove(), TOAST_MS);
  };
}
