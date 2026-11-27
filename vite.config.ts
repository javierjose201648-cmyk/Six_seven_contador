import { defineConfig, loadEnv } from 'vite';
import { DEV_API_PORT } from './server/config.ts';

/** D15 + D20: only this site and the Supabase project. Without a project, only this site. */
function connectSrc(supabaseUrl: string | undefined): string {
  if (!supabaseUrl) return "'self'";
  const { host, origin } = new URL(supabaseUrl);
  return `'self' ${origin} wss://${host}`;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [
      {
        name: 'content-security-policy',
        transformIndexHtml: (html: string) =>
          html.replace('%CONNECT_SRC%', connectSrc(env.VITE_SUPABASE_URL)),
      },
    ],
    server: {
      // `npm run dev:api` serves the API during development.
      proxy: { '/api': `http://localhost:${DEV_API_PORT}` },
    },
  };
});
