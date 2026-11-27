import { el, link } from '../dom';
import { PATHS } from '../routes';
import { STRINGS } from '../strings';
import type { Screen } from './types';

export const welcomeScreen: Screen = (root) => {
  root.append(
    el('main', { class: 'card center' }, [
      el('h1', { class: 'logo' }, [STRINGS.title]),
      el('p', {}, [STRINGS.tagline]),
      link(STRINGS.createAccount, PATHS.register, 'button primary'),
      link(STRINGS.signIn, PATHS.login),
      link(STRINGS.practiceNoAccount, PATHS.practice),
    ]),
  );
};
