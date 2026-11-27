/** What the API needs from the account system. Supabase in production, a fake in tests. */

export type CreateUserResult =
  | { ok: true; id: string }
  | { ok: false; reason: 'exists' | 'weak_password' | 'error' };

export interface AuthProvider {
  /** Returns the user id behind an access token, or null if it is invalid or expired. */
  verifyToken(token: string): Promise<string | null>;
  createUser(email: string, password: string): Promise<CreateUserResult>;
  /** False if the account could not be deleted. */
  deleteUser(id: string): Promise<boolean>;
}
