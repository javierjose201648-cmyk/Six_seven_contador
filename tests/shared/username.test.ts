import { describe, expect, it } from 'vitest';
import {
  internalEmail,
  isWellFormedUsername,
  usernameLower,
  validatePassword,
  validateUsername,
} from '../../shared/username';

describe('validateUsername', () => {
  it.each(['abc', 'Pepe_67', 'A'.repeat(20), '___', '123'])('accepts %s', (name) => {
    expect(validateUsername(name)).toBeNull();
  });

  it.each(['', 'ab', 'A'.repeat(21), 'josé', 'pepe 67', 'pepe-67', 'pepe@x', ' pepe', 'pepe\n'])(
    'rejects %j',
    (name) => {
      expect(validateUsername(name)).toBe('invalid_username');
    },
  );

  it('rejects reserved names in any case', () => {
    expect(validateUsername('admin')).toBe('invalid_username');
    expect(validateUsername('AdMiN')).toBe('invalid_username');
  });

  it.each([
    'mierda',
    'El_Pendejo67',
    'm_i_e_r_d_a',
    'M1ERDA',
    'puta',
    'la_puta_67',
    'puta2000',
    'p3ne',
    'HITLER',
  ])('rejects the offensive name %s', (name) => {
    expect(validateUsername(name)).toBe('invalid_username');
    // Signing in only looks at the form: an account made before the rule still gets in.
    expect(isWellFormedUsername(name)).toBe(true);
  });

  it.each(['computadora', 'disputa_67', 'Vergara', 'analista', 'penelope', 'Essex', 'calculo'])(
    'accepts the innocent name %s',
    (name) => {
      expect(validateUsername(name)).toBeNull();
    },
  );
});

describe('validatePassword', () => {
  it('needs 8 to 72 characters', () => {
    expect(validatePassword('1234567')).toBe('weak_password');
    expect(validatePassword('12345678')).toBeNull();
    expect(validatePassword('x'.repeat(72))).toBeNull();
    expect(validatePassword('x'.repeat(73))).toBe('weak_password');
  });
});

describe('internal e-mail', () => {
  it('ignores the case of the username', () => {
    expect(usernameLower('Pepe_67')).toBe('pepe_67');
    expect(internalEmail('Pepe_67')).toBe('pepe_67@users.contador67.invalid');
    expect(internalEmail('PEPE_67')).toBe(internalEmail('pepe_67'));
  });
});
