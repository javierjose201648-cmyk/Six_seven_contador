import { signOut } from '../../app/account';
import { devMatchForm } from '../components/devMatch';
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
  const dev = devMatchForm(store);
  root.append(
    el('main', { class: 'card center' }, [
      el('h1', {}, [user.username]),
      dot.element,
      record,
      link(STRINGS.practice, PATHS.practice, 'button primary'),
      link(STRINGS.cameraCheck, PATHS.camera),
      dev.element,
      profile,
      button(STRINGS.signOut, () => {
        void signOut(store).then(() => navigate(PATHS.welcome));
      }),
    ]),
  );

  let shown = user;
  const update = (): void => {
    const { user: now, browserOnline } = store.get();
    // The profile needs the network; a link without href cannot be followed.
    if (browserOnline) profile.setAttribute('href', PATHS.profile(user.username));
    else profile.removeAttribute('href');
    profile.setAttribute('aria-disabled', String(!browserOnline));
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
    dev.release();
  };
};
