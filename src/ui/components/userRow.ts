/** One person in a list: name, wins, whether they are around and what can be done. */
import type { FriendDto } from '../../../shared/protocol';
import type { Social } from '../../app/social';
import type { Store } from '../../app/store';
import { button, el, link } from '../dom';
import { canChallenge, socialText } from '../friendsText';
import { PATHS } from '../routes';
import { STRINGS } from '../strings';
import { presenceDot } from './presenceDot';

export function userRow(
  store: Store,
  user: FriendDto,
  actions: readonly Node[],
): { element: HTMLElement; release: () => void } {
  const dot = presenceDot(store, user.id);
  const element = el('li', { class: 'user-row' }, [
    el('div', { class: 'who' }, [
      link(user.username, PATHS.profile(user.username), 'name'),
      el('span', { class: 'note' }, [socialText.wins(user.wins)]),
      dot.element,
    ]),
    el('div', { class: 'actions' }, actions),
  ]);
  return { element, release: () => void dot.release() };
}

/** Sends the camera check first when it was not done in this visit (Plan 05). */
export function challengeButton(store: Store, social: Social, userId: string) {
  const element = button(
    STRINGS.challenge,
    () => {
      if (store.get().cameraChecked) social.report(social.challenge(userId));
      else location.hash = PATHS.cameraThenChallenge(userId);
    },
    'button primary small',
  );
  const render = (): void => {
    const { onlineUsers, browserOnline, invites, activeMatchId } = store.get();
    element.disabled =
      !browserOnline ||
      invites.outgoing !== null ||
      activeMatchId !== null ||
      !canChallenge(onlineUsers.get(userId));
  };
  render();
  return { element, release: store.subscribe(render) };
}

/** Runs the action once; the button stays off until the list is redrawn or it fails. */
export function actionButton(
  social: Social,
  text: string,
  action: () => Promise<unknown>,
  className = 'button small',
): HTMLButtonElement {
  const element = button(
    text,
    () => {
      element.disabled = true;
      social.report(action().finally(() => (element.disabled = false)));
    },
    className,
  );
  return element;
}
