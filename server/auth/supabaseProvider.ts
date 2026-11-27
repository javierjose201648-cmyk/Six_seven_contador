import { createClient } from '@supabase/supabase-js';
import type { AuthProvider } from './provider.js';

/** Uses the secret (service role) key: server only, never in the browser bundle. */
export function createSupabaseAuthProvider(url: string, serviceRoleKey: string): AuthProvider {
  const admin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return {
    async verifyToken(token) {
      const { data, error } = await admin.auth.getUser(token);
      return error || !data.user ? null : data.user.id;
    },
    async createUser(email, password) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (error || !data.user) {
        if (error?.code === 'email_exists') return { ok: false, reason: 'exists' };
        if (error?.code === 'weak_password') return { ok: false, reason: 'weak_password' };
        console.error('createUser failed', error?.code, error?.message);
        return { ok: false, reason: 'error' };
      }
      return { ok: true, id: data.user.id };
    },
    async deleteUser(id) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) console.error('deleteUser failed', error.code, error.message);
      return !error;
    },
  };
}
