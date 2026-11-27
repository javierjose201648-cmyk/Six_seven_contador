import { Hono } from 'hono';
import type { TimeResponse } from '../../shared/protocol.js';

/** No session and no database: the shorter the answer takes, the better the client's estimate. */
export function timeRoutes(now: () => number = Date.now): Hono {
  const app = new Hono();
  app.get('/', (c) => {
    c.header('Cache-Control', 'no-store');
    const response: TimeResponse = { serverTime: now() };
    return c.json(response);
  });
  return app;
}
