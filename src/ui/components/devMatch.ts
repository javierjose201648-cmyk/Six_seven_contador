/**
 * Temporary, development only: starts a battle with a user by name, until the queue (phase 7) and
 * friend challenges (phase 8) exist. Only shown when the API says its development routes are on.
 */
import type { Store } from '../../app/store';
import { api, ClientError } from '../../net/api';
import { el } from '../dom';
import { errorText, STRINGS } from '../strings';

export function devMatchForm(store: Store) {
  const input = el('input', { name: 'opponent', required: '', autocomplete: 'off' });
  const error = el('span', { class: 'error', role: 'alert' });
  const submit = el('button', { type: 'submit', class: 'button' }, [STRINGS.devChallenge]);
  const hint = el('p', { class: 'note' });
  const form = el('form', { class: 'dev' }, [
    el('label', {}, [STRINGS.devOpponent, input]),
    submit,
    hint,
    error,
  ]);

  const render = (): void => {
    const { devTools, cameraChecked, browserOnline } = store.get();
    form.hidden = !devTools;
    submit.disabled = !cameraChecked || !browserOnline;
    hint.textContent = cameraChecked ? '' : STRINGS.checkCameraFirst;
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    error.textContent = '';
    submit.disabled = true;
    void api.devMatch(input.value.trim()).then(
      ({ matchId }) => store.set({ activeMatchId: matchId }),
      (failure: unknown) => {
        console.warn(failure);
        error.textContent = errorText(
          failure instanceof ClientError ? failure.code : 'internal_error',
        );
        render();
      },
    );
  });

  render();
  return { element: form, release: store.subscribe(render) };
}
