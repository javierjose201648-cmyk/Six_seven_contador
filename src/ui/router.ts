import { loadAccount } from '../app/account';
import type { Notices } from '../app/notices';
import type { Social } from '../app/social';
import type { Store } from '../app/store';
import { button, el, link } from './dom';
import { battleRedirect, parseRoute, PATHS, redirectFor } from './routes';
import type { Route } from './routes';
import { battleScreen } from './screens/battle';
import { cameraCheckScreen } from './screens/cameraCheck';
import { loginScreen, registerScreen } from './screens/credentials';
import { friendsScreen } from './screens/friends';
import { homeScreen } from './screens/home';
import { practiceScreen } from './screens/practice';
import { profileScreen } from './screens/profile';
import { queueScreen } from './screens/queue';
import { resultsScreen } from './screens/results';
import { searchScreen } from './screens/search';
import type { Screen, ScreenContext } from './screens/types';
import { welcomeScreen } from './screens/welcome';
import { errorText, STRINGS } from './strings';

function screenFor(route: Route): Screen {
  switch (route.name) {
    case 'welcome':
      return welcomeScreen;
    case 'register':
      return registerScreen;
    case 'login':
      return loginScreen;
    case 'home':
      return homeScreen;
    case 'profile':
      return profileScreen(route.username);
    case 'practice':
      return practiceScreen;
    case 'camera':
      return cameraCheckScreen(route);
    case 'friends':
      return friendsScreen;
    case 'search':
      return searchScreen;
    case 'queue':
      return queueScreen;
    case 'battle':
      return battleScreen(route.id);
    case 'result':
      return resultsScreen(route.id);
  }
}

export function startRouter(
  root: HTMLElement,
  store: Store,
  notices: Notices,
  social: Social,
): void {
  let release: (() => void) | void;
  let mounted: string | null = null;

  const context: ScreenContext = {
    store,
    notices,
    social,
    navigate(hash) {
      if (location.hash === hash) render();
      else location.hash = hash;
    },
  };

  const mount = (key: string, screen: Screen): void => {
    // Do not rebuild the current screen: it would restart the camera or clear a form.
    if (key === mounted) return;
    release?.();
    root.replaceChildren();
    mounted = key;
    release = screen(root, context);
  };

  const render = (): void => {
    const route = parseRoute(location.hash);
    // Práctica never waits for the account: it works without network.
    if (route.name === 'practice') {
      mount('practice', practiceScreen);
      return;
    }
    const { status, user } = store.get();
    if (status === 'loading') {
      mount('loading', loadingScreen);
      return;
    }
    if (status === 'error') {
      mount('error', errorScreen);
      return;
    }
    const redirect =
      redirectFor(route, user !== null) ??
      (user ? battleRedirect(route, store.get().activeMatchId) : null);
    if (redirect) {
      location.replace(redirect);
      return;
    }
    mount(JSON.stringify([route, user?.id ?? null]), screenFor(route));
  };

  window.addEventListener('hashchange', render);
  store.subscribe(render);
  render();
}

const loadingScreen: Screen = (root) => {
  root.append(el('main', { class: 'card center' }, [el('p', {}, [STRINGS.loading])]));
};

const errorScreen: Screen = (root, { store }) => {
  root.append(
    el('main', { class: 'card center' }, [
      el('p', { class: 'error' }, [errorText('offline')]),
      button(STRINGS.retry, () => {
        store.set({ status: 'loading' });
        void loadAccount(store);
      }),
      link(STRINGS.practice, PATHS.practice),
    ]),
  );
};
