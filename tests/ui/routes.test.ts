import { describe, expect, it } from 'vitest';
import { formatWait } from '../../src/ui/battleText';
import { battleRedirect, parseRoute, PATHS, redirectFor } from '../../src/ui/routes';
import { errorText, winRateText } from '../../src/ui/strings';

describe('parseRoute', () => {
  it('reads every path', () => {
    expect(parseRoute('')).toEqual({ name: 'welcome' });
    expect(parseRoute(PATHS.welcome)).toEqual({ name: 'welcome' });
    expect(parseRoute(PATHS.register)).toEqual({ name: 'register' });
    expect(parseRoute(PATHS.login)).toEqual({ name: 'login' });
    expect(parseRoute(PATHS.home)).toEqual({ name: 'home' });
    expect(parseRoute(PATHS.practice)).toEqual({ name: 'practice' });
    expect(parseRoute(PATHS.profile('Pepe_67'))).toEqual({ name: 'profile', username: 'Pepe_67' });
  });

  it('does not take an impossible username', () => {
    expect(parseRoute('#/perfil/')).toEqual({ name: 'home' });
    expect(parseRoute('#/perfil/a%2Fb')).toEqual({ name: 'home' });
  });
});

describe('redirectFor', () => {
  it('keeps visitors without a session out of the private screens', () => {
    expect(redirectFor({ name: 'home' }, false)).toBe(PATHS.welcome);
    expect(redirectFor({ name: 'profile', username: 'a' }, false)).toBe(PATHS.welcome);
  });

  it('sends a signed-in player home from the entry screens', () => {
    for (const name of ['welcome', 'register', 'login'] as const) {
      expect(redirectFor({ name }, true)).toBe(PATHS.home);
      expect(redirectFor({ name }, false)).toBeNull();
    }
  });

  it('leaves Práctica open to everyone', () => {
    expect(redirectFor({ name: 'practice' }, false)).toBeNull();
    expect(redirectFor({ name: 'practice' }, true)).toBeNull();
  });
});

describe('battle routes', () => {
  const id = '11111111-1111-4111-8111-111111111111';

  it('reads the camera, battle and result paths', () => {
    expect(parseRoute(PATHS.camera)).toEqual({ name: 'camera', next: 'home' });
    expect(parseRoute(PATHS.cameraThenQueue)).toEqual({ name: 'camera', next: 'queue' });
    expect(parseRoute(PATHS.queue)).toEqual({ name: 'queue' });
    expect(redirectFor({ name: 'queue' }, false)).toBe(PATHS.welcome);
    expect(battleRedirect({ name: 'queue' }, id)).toBe(PATHS.battle(id));
    expect(parseRoute(PATHS.battle(id))).toEqual({ name: 'battle', id });
    expect(parseRoute(PATHS.result(id))).toEqual({ name: 'result', id });
    expect(parseRoute('#/batalla/x')).toEqual({ name: 'home' });
    expect(redirectFor({ name: 'battle', id }, false)).toBe(PATHS.welcome);
  });

  it('takes a player with an unfinished match back to it, except from Práctica', () => {
    expect(battleRedirect({ name: 'home' }, id)).toBe(PATHS.battle(id));
    expect(battleRedirect({ name: 'result', id }, id)).toBe(PATHS.battle(id));
    expect(battleRedirect({ name: 'battle', id }, id)).toBeNull();
    expect(battleRedirect({ name: 'practice' }, id)).toBeNull();
    expect(battleRedirect({ name: 'home' }, null)).toBeNull();
  });
});

describe('texts', () => {
  it('shows the time waited in the queue', () => {
    expect(formatWait(-5)).toBe('0:00');
    expect(formatWait(7900)).toBe('0:07');
    expect(formatWait(150_000)).toBe('2:30');
  });

  it('translates the errors the player can meet', () => {
    expect(errorText('username_taken')).toBe('Ese nombre ya está ocupado');
    expect(errorText('invalid_credentials')).toBe('Usuario o contraseña incorrectos');
  });

  it('shows the share of matches won', () => {
    expect(winRateText(0, 0, 0)).toBe('—');
    expect(winRateText(1, 1, 1)).toBe('33 %');
    expect(winRateText(2, 0, 0)).toBe('100 %');
  });
});
