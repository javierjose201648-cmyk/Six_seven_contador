import { signOut } from '../../app/account';
import { button, el, link } from '../dom';
import { PATHS } from '../routes';
import { STRINGS } from '../strings';
import { recordList } from './record';
import type { Screen } from './types';

export const homeScreen: Screen = (root, { store, navigate }) => {
  const { user } = store.get();
  if (!user) return;
  root.append(
    el('main', { class: 'card center' }, [
      el('h1', {}, [user.username]),
      recordList(user.wins, user.losses, user.draws),
      link(STRINGS.practice, PATHS.practice, 'button primary'),
      link(STRINGS.myProfile, PATHS.profile(user.username)),
      button(STRINGS.signOut, () => {
        void signOut(store).then(() => navigate(PATHS.welcome));
      }),
    ]),
  );
};
