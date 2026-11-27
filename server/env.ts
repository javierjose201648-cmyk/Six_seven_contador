import type { AppDeps } from './app.js';
import { createSupabaseAuthProvider } from './auth/supabaseProvider.js';
import { createDb } from './db/client.js';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

/** The real dependencies, from environment variables (.env.local or Vercel). */
export function depsFromEnv(): AppDeps {
  return {
    db: createDb(required('DATABASE_URL')),
    auth: createSupabaseAuthProvider(
      required('VITE_SUPABASE_URL'),
      required('SUPABASE_SERVICE_ROLE_KEY'),
    ),
  };
}
