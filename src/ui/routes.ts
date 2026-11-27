/** Hash routes. Pure: which screen a hash means and where a visitor is allowed to be. */

export type Route =
  | { name: 'welcome' }
  | { name: 'register' }
  | { name: 'login' }
  | { name: 'home' }
  | { name: 'profile'; username: string }
  | { name: 'practice' }
  | { name: 'camera'; next: 'home' | 'queue' }
  | { name: 'queue' }
  | { name: 'battle'; id: string }
  | { name: 'result'; id: string };

export const PATHS = {
  welcome: '#/',
  register: '#/registro',
  login: '#/entrar',
  home: '#/inicio',
  practice: '#/practica',
  profile: (username: string) => `#/perfil/${encodeURIComponent(username)}`,
  camera: '#/camara',
  /** Camera check that goes on to the queue. */
  cameraThenQueue: '#/camara/cola',
  queue: '#/cola',
  battle: (id: string) => `#/batalla/${id}`,
  result: (id: string) => `#/resultado/${id}`,
} as const;

const MATCH_ID = /^[0-9a-f-]{36}$/;

export function parseRoute(hash: string): Route {
  const [first = '', second = ''] = hash.replace(/^#\/?/, '').split('/');
  switch (first) {
    case 'registro':
      return { name: 'register' };
    case 'entrar':
      return { name: 'login' };
    case 'inicio':
      return { name: 'home' };
    case 'practica':
      return { name: 'practice' };
    case 'perfil':
      return /^[A-Za-z0-9_]+$/.test(second)
        ? { name: 'profile', username: second }
        : { name: 'home' };
    case 'camara':
      return { name: 'camera', next: second === 'cola' ? 'queue' : 'home' };
    case 'cola':
      return { name: 'queue' };
    case 'batalla':
      return MATCH_ID.test(second) ? { name: 'battle', id: second } : { name: 'home' };
    case 'resultado':
      return MATCH_ID.test(second) ? { name: 'result', id: second } : { name: 'home' };
    default:
      return { name: 'welcome' };
  }
}

/** An unfinished match takes the player back to it from any screen but Práctica. */
export function battleRedirect(route: Route, activeMatchId: string | null): string | null {
  if (!activeMatchId || route.name === 'practice') return null;
  return route.name === 'battle' && route.id === activeMatchId
    ? null
    : PATHS.battle(activeMatchId);
}

/** Returns the hash to move to, or null to stay. Práctica is open to everyone. */
export function redirectFor(route: Route, signedIn: boolean): string | null {
  switch (route.name) {
    case 'practice':
      return null;
    case 'welcome':
    case 'register':
    case 'login':
      return signedIn ? PATHS.home : null;
    case 'home':
    case 'profile':
    case 'camera':
    case 'queue':
    case 'battle':
    case 'result':
      return signedIn ? null : PATHS.welcome;
  }
}
