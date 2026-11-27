import { internalEmail, isWellFormedUsername } from '../../shared/username';
import { api, ClientError } from './api';
import { getSupabase } from './supabase';

function requireClient() {
  const client = getSupabase();
  if (!client) throw new ClientError('not_configured');
  return client;
}

export async function login(username: string, password: string): Promise<void> {
  const client = requireClient();
  // A name that cannot exist gets the same answer as a wrong password.
  if (!isWellFormedUsername(username)) throw new ClientError('invalid_credentials');
  const { error } = await client.auth.signInWithPassword({
    email: internalEmail(username),
    password,
  });
  if (!error) return;
  throw new ClientError(error.code === 'invalid_credentials' ? 'invalid_credentials' : 'offline');
}

/** The API creates the account (it checks the name first); then the browser signs in. */
export async function register(username: string, password: string): Promise<void> {
  requireClient();
  await api.register({ username, password });
  await login(username, password);
}

export async function logout(): Promise<void> {
  // Local scope: closes this browser's session even without network.
  await getSupabase()?.auth.signOut({ scope: 'local' });
}

export async function hasSession(): Promise<boolean> {
  const result = await getSupabase()?.auth.getSession();
  return Boolean(result?.data.session);
}
