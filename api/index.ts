/** The only Vercel Function: vercel.json rewrites every /api/* path here. */
import { handle } from 'hono/vercel';
import { createApp } from '../server/app.js';
import { depsFromEnv } from '../server/env.js';

const handler = handle(createApp(depsFromEnv));

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
