/** A confirmation over the screen. Returns what closes it. */
import { button, el } from '../dom';
import { STRINGS } from '../strings';

export function confirmDialog(
  parent: HTMLElement,
  text: string,
  confirmText: string,
  onConfirm: () => void,
): () => void {
  const dialog = el('dialog', { class: 'card center' });
  const close = (): void => dialog.remove();
  dialog.append(
    el('p', {}, [text]),
    button(
      confirmText,
      () => {
        close();
        onConfirm();
      },
      'button danger',
    ),
    button(STRINGS.cancel, close),
  );
  // Escape closes it too.
  dialog.addEventListener('close', close);
  parent.append(dialog);
  dialog.showModal();
  return close;
}
