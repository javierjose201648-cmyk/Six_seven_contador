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

export type UsernameError = 'invalid_username';
export type PasswordError = 'weak_password';

export function usernameLower(username: string): string {
  return username.toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return (
    username.length >= USERNAME_MIN &&
    username.length <= USERNAME_MAX &&
    USERNAME_PATTERN.test(username) &&
    !RESERVED_USERNAMES.includes(usernameLower(username))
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
