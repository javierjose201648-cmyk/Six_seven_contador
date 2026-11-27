import { z } from 'zod';
import { PASSWORD_MAX, USERNAME_MAX } from './username.js';

/** Wire format of the API. Validation of the username/password rules lives in shared/username.ts. */

export const registerRequestSchema = z.object({
  // Loose size bounds only; the real rules produce specific error codes in the route.
  username: z.string().max(USERNAME_MAX * 4),
  password: z.string().max(PASSWORD_MAX * 4),
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

export interface UserDto {
  id: string;
  username: string;
  wins: number;
  losses: number;
  draws: number;
}

export interface PublicProfileDto {
  username: string;
  wins: number;
  losses: number;
  draws: number;
  createdAt: string;
}

export interface RegisterResponse {
  user: UserDto;
}

export interface MeResponse {
  user: UserDto;
  /** Phase 6: lets the client return to a match after a reload. */
  activeMatch: null;
}

export const ERROR_CODES = [
  'invalid_username',
  'weak_password',
  'username_taken',
  'unauthorized',
  'not_found',
  'invalid_request',
  'internal_error',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ApiErrorBody {
  error: { code: ErrorCode; message: string };
}
