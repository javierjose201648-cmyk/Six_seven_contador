/** Hash routes. Pure: which screen a hash means and where a visitor is allowed to be. */

export type Route =
  | { name: 'welcome' }
  | { name: 'register' }
  | { name: 'login' }
  | { name: 'home' }
  | { name: 'profile'; username: string }
  | { name: 'practice' };

export const PATHS = {
  welcome: '#/',
  register: '#/registro',
  login: '#/entrar',
  home: '#/inicio',
  practice: '#/practica',
  profile: (username: string) => `#/perfil/${encodeURIComponent(username)}`,
} as const;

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
    default:
      return { name: 'welcome' };
  }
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
      return signedIn ? null : PATHS.welcome;
  }
}
