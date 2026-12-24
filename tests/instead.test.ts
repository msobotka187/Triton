import { describe, expect, it } from 'vitest';
import { insteadName, keyNameOf } from '../src/note-names';

describe('insteadName', () => {
  it('spells a black key the way the sheet does', () => {
    expect(insteadName(66, 65, 0, 'en')).toBe('F♯');
    expect(insteadName(66, 65, -5, 'en')).toBe('G♭');
  });

  it('uses the names of the language', () => {
    expect([70, 71].map((key) => insteadName(key, 69, -1, 'cs'))).toEqual(['B', 'H']);
    expect(insteadName(63, 62, -3, 'cs')).toBe('E♭');
    expect(insteadName(63, 62, -3, 'fr')).toBe('Mi♭');
  });

  it('tells the octave only when the key is far off', () => {
    expect(insteadName(72, 60, 0, 'en')).toBe('C5');
    expect(insteadName(66, 60, 1, 'en')).toBe('F♯');
  });
});

describe('keyNameOf', () => {
  it('writes sharps or flats after the scale', () => {
    expect([1, -5, 0, -1].map((fifths) => keyNameOf(66, fifths, 'cs'))).toEqual(['F♯4', 'G♭4', 'F♯4', 'G♭4']);
    expect([keyNameOf(65, 6, 'en'), keyNameOf(71, -6, 'en')]).toEqual(['E♯4', 'C♭5']);
  });

  it('names white keys the local way', () => {
    expect([keyNameOf(69, 0, 'en'), keyNameOf(60, 0, 'it'), keyNameOf(71, 0, 'de')]).toEqual(['A4', 'Do4', 'H4']);
  });
});
