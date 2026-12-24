import { describe, expect, it } from 'vitest';
import { insteadName } from '../src/i18n';

describe('insteadName', () => {
  it('spells a black key the way the sheet does', () => {
    expect(insteadName(66, 65, false, 'en')).toBe('F♯');
    expect(insteadName(66, 65, true, 'en')).toBe('G♭');
  });

  it('uses the names of the language', () => {
    expect([70, 71].map((key) => insteadName(key, 69, true, 'cs'))).toEqual(['B', 'H']);
    expect(insteadName(63, 62, true, 'cs')).toBe('Es');
    expect(insteadName(63, 62, true, 'fr')).toBe('Mi♭');
  });

  it('tells the octave only when the key is far off', () => {
    expect(insteadName(72, 60, false, 'en')).toBe('C5');
    expect(insteadName(66, 60, false, 'en')).toBe('F♯');
  });
});
