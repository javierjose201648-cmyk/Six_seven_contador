/** Username rules (Plan 01). Pure: the same functions validate in the client and the server. */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const USERNAME_PATTERN = /^[A-Za-z0-9_]+$/;

export const PASSWORD_MIN = 8;
/** Supabase hashes with bcrypt, which ignores everything after 72 bytes. */
export const PASSWORD_MAX = 72;

/** The internal e-mail domain is reserved (RFC 2606): it never receives mail. */
export const INTERNAL_EMAIL_DOMAIN = 'users.contador67.invalid';

/** Names nobody can take because they look like the game or its staff. Compared in lowercase. */
export const RESERVED_USERNAMES: readonly string[] = [
  'admin',
  'administrador',
  'root',
  'system',
  'sistema',
  'soporte',
  'support',
  'moderador',
  'mod',
  'contador67',
  'contador_67',
  'six_seven',
  'sixseven',
  'anonimo',
  'invitado',
  'guest',
  'null',
  'undefined',
  // Would hide behind GET /api/users/search.
  'search',
];

/** Offensive words refused wherever they appear in a name (Plan 08 §7). */
const BANNED_ANYWHERE = [
  'mierda',
  'pendej',
  'cabron',
  'chinga',
  'maricon',
  'hijueputa',
  'hijodeputa',
  'putamadre',
  'porno',
  'violador',
  'fuck',
  'bitch',
  'nigger',
  'nigga',
  'hitler',
];

/**
 * Short ones, refused only as a whole word (between `_` or digits): inside other words they are
 * innocent, as in "computadora" or "Vergara".
 */
const BANNED_WORDS = [
  'puta',
  'putas',
  'puto',
  'putos',
  'verga',
  'culo',
  'pene',
  'vagina',
  'tetas',
  'sexo',
  'sex',
  'joto',
  'zorra',
  'pinga',
  'polla',
  'nazi',
  'shit',
  'dick',
  'cunt',
  'rape',
  'kkk',
];

/** Digits often written in place of letters. */
const LOOKALIKES: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };

function isOffensive(username: string): boolean {
  const lower = usernameLower(username);
  const spellings = [lower, lower.replace(/[013457]/g, (digit) => LOOKALIKES[digit]!)];
  return spellings.some((spelling) => {
    const joined = spelling.replace(/[_0-9]/g, '');
    return (
      BANNED_ANYWHERE.some((banned) => joined.includes(banned)) ||
      spelling.split(/[_0-9]+/).some((word) => BANNED_WORDS.includes(word))
    );
  });
}

export type UsernameError = 'invalid_username';
export type PasswordError = 'weak_password';

export function usernameLower(username: string): string {
  return username.toLowerCase();
}

/** Length and characters only: what signing in checks, so that no existing account is locked out. */
export function isWellFormedUsername(username: string): boolean {
  return (
    username.length >= USERNAME_MIN &&
    username.length <= USERNAME_MAX &&
    USERNAME_PATTERN.test(username)
  );
}

/** What a new account needs. */
export function isValidUsername(username: string): boolean {
  return (
    isWellFormedUsername(username) &&
    !RESERVED_USERNAMES.includes(usernameLower(username)) &&
    !isOffensive(username)
  );
}

export function validateUsername(username: string): UsernameError | null {
  return isValidUsername(username) ? null : 'invalid_username';
}

export function validatePassword(password: string): PasswordError | null {
  return password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX ? null : 'weak_password';
}

/** Supabase Auth wants an e-mail; the player only has a username. */
export function internalEmail(username: string): string {
  return `${usernameLower(username)}@${INTERNAL_EMAIL_DOMAIN}`;
}
