import { describe, expect, it } from 'vitest';
import { keyLabel } from '../src/i18n';
import { KEYS, keyById, position, toMidi, WRITTEN_HIGH, WRITTEN_LOW } from '../src/theory';
import { midi } from './names';

/** Written out by hand: each scale as spelled in any theory book. */
const SCALES: Record<string, string> = {
  'C major': 'C D E F G A B',
  'G major (1♯)': 'G A B C D E F#',
  'D major (2♯)': 'D E F# G A B C#',
  'A major (3♯)': 'A B C# D E F# G#',
  'E major (4♯)': 'E F# G# A B C# D#',
  'B major (5♯)': 'B C# D# E F# G# A#',
  'F♯ major (6♯)': 'F# G# A# B C# D# E#',
  'C♯ major (7♯)': 'C# D# E# F# G# A# B#',
  'F major (1♭)': 'F G A Bb C D E',
  'B♭ major (2♭)': 'Bb C D Eb F G A',
  'E♭ major (3♭)': 'Eb F G Ab Bb C D',
  'A♭ major (4♭)': 'Ab Bb C Db Eb F G',
  'D♭ major (5♭)': 'Db Eb F Gb Ab Bb C',
  'G♭ major (6♭)': 'Gb Ab Bb Cb Db Eb F',
  'C♭ major (7♭)': 'Cb Db Eb Fb Gb Ab Bb',
  'A minor': 'A B C D E F G',
  'E minor (1♯)': 'E F# G A B C D',
  'B minor (2♯)': 'B C# D E F# G A',
  'F♯ minor (3♯)': 'F# G# A B C# D E',
  'C♯ minor (4♯)': 'C# D# E F# G# A B',
  'G♯ minor (5♯)': 'G# A# B C# D# E F#',
  'D♯ minor (6♯)': 'D# E# F# G# A# B C#',
  'A♯ minor (7♯)': 'A# B# C# D# E# F# G#',
  'D minor (1♭)': 'D E F G A Bb C',
  'G minor (2♭)': 'G A Bb C D Eb F',
  'C minor (3♭)': 'C D Eb F G Ab Bb',
  'F minor (4♭)': 'F G Ab Bb C Db Eb',
  'B♭ minor (5♭)': 'Bb C Db Eb F Gb Ab',
  'E♭ minor (6♭)': 'Eb F Gb Ab Bb Cb Db',
  'A♭ minor (7♭)': 'Ab Bb Cb Db Eb Fb Gb',
};

const LETTERS = 'CDEFGAB';

describe('key signatures', () => {
  it('offers exactly the 15 major and 15 natural minor keys', () => {
    expect(KEYS.map((k) => keyLabel(k, 'en')).sort()).toEqual(Object.keys(SCALES).sort());
    expect(new Set(KEYS.map((k) => k.id)).size).toBe(30);
  });

  it.each(Object.entries(SCALES))('%s maps every written note to the right pitch', (label, scale) => {
    const key = KEYS.find((k) => keyLabel(k, 'en') === label)!;
    const names = scale.split(' ');
    expect(key.tonic).toBe(names[0]);

    for (let pos = WRITTEN_LOW; pos <= WRITTEN_HIGH; pos++) {
      const letter = LETTERS[pos % 7];
      const name = names.find((n) => n[0] === letter)!;
      expect(toMidi(pos, key.signature), `${name} in ${label}`).toBe(
        midi(name + Math.floor(pos / 7)),
      );
    }
  });

  it('has a written range of A3 to A5', () => {
    expect(toMidi(WRITTEN_LOW, 0)).toBe(57);
    expect(toMidi(WRITTEN_HIGH, 0)).toBe(81);
  });
});

describe('enharmonic spellings', () => {
  const sounding = (letter: 'C' | 'E' | 'F' | 'B', octave: number, id: string) =>
    toMidi(position(letter, octave), keyById(id).signature);

  it('resolves C♭ and B to the same key', () => {
    expect(sounding('C', 5, 'Cb-major')).toBe(sounding('B', 4, 'C-major'));
  });
  it('resolves B♯ and C to the same key, across the octave boundary', () => {
    expect(sounding('B', 4, 'C#-major')).toBe(sounding('C', 5, 'C-major'));
  });
  it('resolves E♯/F and F♭/E', () => {
    expect(sounding('E', 4, 'F#-major')).toBe(sounding('F', 4, 'C-major'));
    expect(sounding('F', 4, 'Cb-major')).toBe(sounding('E', 4, 'C-major'));
  });
  it('makes G♭ major and F♯ major sound alike', () => {
    expect(toMidi(position('G', 4), -6)).toBe(toMidi(position('F', 4), 6));
  });
});
