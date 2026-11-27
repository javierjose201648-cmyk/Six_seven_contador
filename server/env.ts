import type { AppDeps } from './app.js';
import { createSupabaseAuthProvider } from './auth/supabaseProvider.js';
import { createDb } from './db/client.js';
import { createNotifier } from './realtime/notify.js';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

/** The real dependencies, from environment variables (.env.local or Vercel). */
export function depsFromEnv(): AppDeps {
  const url = required('VITE_SUPABASE_URL');
  const serviceRoleKey = required('SUPABASE_SERVICE_ROLE_KEY');
  return {
    db: createDb(required('DATABASE_URL')),
    auth: createSupabaseAuthProvider(url, serviceRoleKey),
    notifier: createNotifier(url, serviceRoleKey),
    // VERCEL_ENV is set by Vercel: production never gets them, whatever the variable says.
    devRoutes: process.env.ENABLE_DEV_ROUTES === 'true' && process.env.VERCEL_ENV !== 'production',
  };
}
