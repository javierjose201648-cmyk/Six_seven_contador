import { describe, expect, it } from 'vitest';
import { canChallenge, invitesOnScreen, standingWith } from '../../src/ui/friendsText';
import { battleRedirect, parseRoute, PATHS, redirectFor } from '../../src/ui/routes';
import type { InviteDto, InvitesResponse } from '../../shared/protocol';

const ID = '11111111-1111-4111-8111-111111111111';
const other = { id: ID, username: 'Beto', wins: 0 };

describe('routes of friends', () => {
  it('reads them and keeps visitors out', () => {
    expect(parseRoute(PATHS.friends)).toEqual({ name: 'friends' });
    expect(parseRoute(PATHS.search)).toEqual({ name: 'search' });
    expect(parseRoute(PATHS.cameraThenChallenge(ID))).toEqual({
      name: 'camera',
      next: 'challenge',
      target: ID,
    });
    expect(parseRoute(PATHS.cameraThenAccept(ID))).toEqual({
      name: 'camera',
      next: 'accept',
      target: ID,
    });
    expect(parseRoute('#/camara/retar/x')).toEqual({ name: 'camera', next: 'home' });
    expect(redirectFor({ name: 'friends' }, false)).toBe(PATHS.welcome);
    expect(redirectFor({ name: 'search' }, false)).toBe(PATHS.welcome);
    expect(battleRedirect({ name: 'friends' }, ID)).toBe(PATHS.battle(ID));
  });
});

describe('canChallenge', () => {
  it('needs the friend online and not playing', () => {
    expect(canChallenge('idle')).toBe(true);
    expect(canChallenge('queue')).toBe(true);
    expect(canChallenge('match')).toBe(false);
    expect(canChallenge(undefined)).toBe(false);
  });
});

describe('standingWith', () => {
  const none = { incoming: [], outgoing: [] };
  const request = { id: 'r', user: other };

  it('says which buttons go with a user', () => {
    expect(standingWith(ID, [], none).relation).toBe('none');
    expect(standingWith(ID, [other], none).relation).toBe('friends');
    expect(standingWith(ID, [], { ...none, incoming: [request] })).toEqual({
      relation: 'incoming',
      requestId: 'r',
    });
    expect(standingWith(ID, [], { ...none, outgoing: [request] }).relation).toBe('outgoing');
  });
});

describe('invitesOnScreen', () => {
  const invite: InviteDto = { id: ID, from: other, to: other, expiresAt: 0 };
  const invites: InvitesResponse = { incoming: [invite], outgoing: invite };
  const nothing = { incoming: [], outgoing: null };

  it('shows them over any online screen', () => {
    for (const name of ['home', 'friends', 'search', 'queue'] as const) {
      expect(invitesOnScreen({ name }, invites, false)).toEqual(invites);
    }
  });

  it('hides them in Práctica, in a battle and during a match', () => {
    expect(invitesOnScreen({ name: 'practice' }, invites, false)).toEqual(nothing);
    expect(invitesOnScreen({ name: 'battle', id: ID }, invites, false)).toEqual(nothing);
    expect(invitesOnScreen({ name: 'home' }, invites, true)).toEqual(nothing);
  });

  it('does not ask again about the one being accepted', () => {
    const route = { name: 'camera', next: 'accept', target: ID } as const;
    expect(invitesOnScreen(route, invites, false)).toEqual({ incoming: [], outgoing: invite });
  });
});
