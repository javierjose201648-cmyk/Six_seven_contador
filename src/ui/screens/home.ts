import { signOut } from '../../app/account';
import { presenceDot } from '../components/presenceDot';
import { button, el, link } from '../dom';
import { PATHS } from '../routes';
import { STRINGS } from '../strings';
import { recordList } from './record';
import type { Screen } from './types';

export const homeScreen: Screen = (root, { store, navigate }) => {
  const { user } = store.get();
  if (!user) return;
  let record = recordList(user.wins, user.losses, user.draws);
  const dot = presenceDot(store, user.id);
  const profile = link(STRINGS.myProfile, PATHS.profile(user.username));
  const battle = link(STRINGS.randomBattle, PATHS.queue, 'button primary big');
  root.append(
    el('main', { class: 'card center' }, [
      el('h1', {}, [user.username]),
      dot.element,
      record,
      battle,
      link(STRINGS.practice, PATHS.practice, 'button'),
      link(STRINGS.cameraCheck, PATHS.camera),
      profile,
      button(STRINGS.signOut, () => {
        void signOut(store).then(() => navigate(PATHS.welcome));
      }),
    ]),
  );

  let shown = user;
  const update = (): void => {
    const { user: now, browserOnline } = store.get();
    // These need the network; a link without href cannot be followed.
    for (const [element, path] of [
      [profile, PATHS.profile(user.username)],
      [battle, PATHS.queue],
    ] as const) {
      if (browserOnline) element.setAttribute('href', path);
      else element.removeAttribute('href');
      element.setAttribute('aria-disabled', String(!browserOnline));
    }
    if (!now || now === shown) return;
    shown = now;
    const next = recordList(now.wins, now.losses, now.draws);
    record.replaceWith(next);
    record = next;
  };
  update();
  const unsubscribe = store.subscribe(update);

  return () => {
    unsubscribe();
    dot.release();
  };
};
