/** `npm run dev:api`: the same Hono app as production, on Node. Vite proxies /api here. */
import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { DEV_API_PORT } from './config.js';
import { depsFromEnv } from './env.js';

serve({ fetch: createApp(depsFromEnv).fetch, port: DEV_API_PORT }, ({ port }) => {
  console.log(`API en http://localhost:${port}/api`);
});
