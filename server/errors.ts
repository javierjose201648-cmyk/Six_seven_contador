import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ApiErrorBody, ErrorCode } from '../shared/protocol.js';

export function apiError(c: Context, status: ContentfulStatusCode, code: ErrorCode, message: string) {
  const body: ApiErrorBody = { error: { code, message } };
  return c.json(body, status);
}

/** The HTTP status of each way a game rule says no. */
const RULE_STATUS = {
  invalid_request: 400,
  not_found: 404,
  not_friends: 403,
  request_cooldown: 409,
  friend_limit: 409,
  pending_limit: 409,
  match_busy: 409,
  invite_pending: 409,
  invite_gone: 409,
} as const satisfies Partial<Record<ErrorCode, ContentfulStatusCode>>;

export function ruleError(c: Context, code: keyof typeof RULE_STATUS) {
  return apiError(c, RULE_STATUS[code], code, code);
}
