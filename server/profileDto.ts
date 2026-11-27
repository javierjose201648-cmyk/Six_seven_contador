import type { UserDto } from '../shared/protocol.js';
import type { Profile } from './db/schema.js';

export function toUserDto({ id, username, wins, losses, draws }: Profile): UserDto {
  return { id, username, wins, losses, draws };
}
