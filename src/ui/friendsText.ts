/** What the friend and invitation screens say and show, according to what is going on. Pure. */
import type { Relation } from '../../shared/friendRules';
import type { PresenceStatus } from '../../shared/presence';
import type { FriendDto, FriendRequestsResponse, InviteDto } from '../../shared/protocol';
import type { InvitesResponse } from '../../shared/protocol';
import type { Route } from './routes';

export const PRESENCE_TEXTS: Record<PresenceStatus | 'offline', string> = {
  idle: 'En línea',
  queue: 'Buscando rival',
  match: 'En partida',
  offline: 'Fuera de línea',
};

/** "Retar" needs the friend to have the game open and not be playing. */
export const canChallenge = (status: PresenceStatus | undefined): boolean =>
  status !== undefined && status !== 'match';

export interface Standing {
  relation: Relation;
  /** The pending request between us, if there is one. */
  requestId: string | null;
}

export function standingWith(
  userId: string,
  friends: readonly FriendDto[],
  requests: FriendRequestsResponse,
): Standing {
  if (friends.some((friend) => friend.id === userId)) {
    return { relation: 'friends', requestId: null };
  }
  const incoming = requests.incoming.find((request) => request.user.id === userId);
  if (incoming) return { relation: 'incoming', requestId: incoming.id };
  const outgoing = requests.outgoing.find((request) => request.user.id === userId);
  if (outgoing) return { relation: 'outgoing', requestId: outgoing.id };
  return { relation: 'none', requestId: null };
}

/**
 * The invitations to show over a screen. None over Práctica or a battle; the one already being
 * accepted (in the camera check) is not asked about again.
 */
export function invitesOnScreen(
  route: Route,
  invites: InvitesResponse,
  inMatch: boolean,
): InvitesResponse {
  if (inMatch || route.name === 'practice' || route.name === 'battle') {
    return { incoming: [], outgoing: null };
  }
  const accepting = route.name === 'camera' && route.next === 'accept' ? route.target : null;
  return {
    incoming: invites.incoming.filter((invite: InviteDto) => invite.id !== accepting),
    outgoing: invites.outgoing,
  };
}

export const socialText = {
  requestReceived: (name: string) => `${name} te mandó una solicitud de amistad`,
  requestAccepted: (name: string) => `${name} aceptó tu solicitud`,
  challenges: (name: string) => `${name} te reta a una batalla`,
  waiting: (name: string) => `Esperando a ${name}…`,
  declined: (name: string) => `${name} no aceptó la batalla`,
  sentExpired: (name: string) => `El reto a ${name} caducó`,
  receivedExpired: (name: string) => `El reto de ${name} caducó`,
  confirmRemove: (name: string) => `¿Eliminar a ${name} de tus amigos?`,
  wins: (n: number) => (n === 1 ? '1 victoria' : `${n} victorias`),
};
