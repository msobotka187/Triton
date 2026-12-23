import { describe, expect, it } from 'vitest';
import { keysForMelody, melodyExercise, randomExercise } from '../src/exercises';
import { keyLabel } from '../src/i18n';
import { ALL_NOTES, MELODIES, melodyById, nextMelody, parseLine, signLength } from '../src/melodies';
import { KEYS, keyById, keysOfMode, toMidi, WRITTEN_HIGH, WRITTEN_LOW } from '../src/theory';
import { midi } from './names';
import { PUBLISHED } from './published';

describe('random exercises', () => {
  it.each(KEYS.map((k) => [keyLabel(k, 'en'), k] as const))('%s: 16 in-scale notes, no repeats', (_, key) => {
    const seen = new Set<number>();
    for (let run = 0; run < 200; run++) {
      const { notes } = randomExercise(key);
      expect(notes).toHaveLength(16);
      notes.forEach((n, i) => {
        seen.add(n.position);
        expect(n.position).toBeGreaterThanOrEqual(WRITTEN_LOW);
        expect(n.position).toBeLessThanOrEqual(WRITTEN_HIGH);
        expect(n.midi).toBe(toMidi(n.position, key.signature));
        if (i) expect(n.midi).not.toBe(notes[i - 1].midi);
        expect(n).toMatchObject({ start: i, length: 1 });
      });
    }
    expect(seen.size).toBe(15); // the whole range gets used
  });
});

describe('melodies', () => {
  it('has at least 10 tunes in both modes with unique ids', () => {
    expect(MELODIES.length).toBeGreaterThanOrEqual(10);
    expect(new Set(MELODIES.map((m) => m.mode))).toEqual(new Set(['major', 'minor']));
    expect(new Set(MELODIES.map((m) => m.id)).size).toBe(MELODIES.length);
  });

  const cases = MELODIES.flatMap((m) => keysForMelody(m).map((k) => [m.title, keyLabel(k, 'en'), m, k] as const));
  it.each(cases)('%s stays in range in %s', (_t, _k, melody, key) => {
    const { notes } = melodyExercise(melody, key);
    for (const n of notes) {
      expect(n.position).toBeGreaterThanOrEqual(WRITTEN_LOW);
      expect(n.position).toBeLessThanOrEqual(WRITTEN_HIGH);
      // Always on the D3–E6 piano.
      expect(n.midi).toBeGreaterThanOrEqual(50);
      expect(n.midi).toBeLessThanOrEqual(88);
    }
  });

  it.each(MELODIES.map((m) => [m.title, m] as const))('%s keeps its shape in every key', (_, melody) => {
    const shapes = keysForMelody(melody).map((key) => {
      const { notes } = melodyExercise(melody, key);
      return notes.map((n) => n.midi - notes[0].midi).join(' ');
    });
    expect(new Set(shapes).size).toBe(1);
  });

  it('offers every song in all 15 keys and every theme in its own key', () => {
    for (const m of MELODIES) {
      const keys = keysForMelody(m);
      if (m.home) expect(keys, m.title).toContain(keyById(m.home));
      else expect(keys, m.title).toEqual(keysOfMode(m.mode));
    }
  });

  it('refuses a key where the tune leaves the staff', () => {
    const wide = { ...melodyById('mary'), lines: [parseLine("1,q 1q 1'q 2'q")] };
    expect(keysForMelody(wide)).toEqual([]);
    expect(() => melodyExercise(wide, keyById('C-major'))).toThrow();
  });

  it('refuses a key of the other mode', () => {
    expect(() => melodyExercise(melodyById('mary'), keyById('A-minor'))).toThrow();
  });

  it("goes through every tune in the menu's order", () => {
    let m = MELODIES[0];
    const seen = new Set<string>();
    while (!seen.has(m.id)) {
      seen.add(m.id);
      m = nextMelody(m);
    }
    expect([...seen]).toEqual(MELODIES.map((x) => x.id));
  });

  it('rejects malformed notes', () => {
    for (const bad of ['1q 8q', '1', '1q 2x', "r'q", '1q | | 2q']) {
      expect(() => parseLine(bad), bad).toThrow();
    }
  });
});

describe('all notes', () => {
  const { notes, lines } = melodyExercise(ALL_NOTES, keyById('C-major'));

  it('covers every key from A3 to A5 once, in order', () => {
    expect(notes.map((n) => n.midi)).toEqual(Array.from({ length: 25 }, (_, i) => midi('A3') + i));
  });

  it('prints a sharp on exactly the black keys', () => {
    const black = [1, 3, 6, 8, 10];
    expect(lines.flat(2).map((s) => s.accidental)).toEqual(
      notes.map((n) => (black.includes(n.midi % 12) ? '#' : null)),
    );
  });
});

describe('accidentals', () => {
  const printed = (line: string, keyId: string) => {
    const mode = keyById(keyId).mode;
    const tune = { ...melodyById(mode === 'major' ? 'mary' : 'swan-lake'), lines: [parseLine(line)] };
    const { lines, notes } = melodyExercise(tune, keyById(keyId));
    return { signs: lines[0].flat().map((s) => s.accidental), midi: notes.map((n) => n.midi) };
  };

  it('raises and lowers from the key signature', () => {
    // A minor: D♯5, D5, B♭4. B minor: E♯, E, C♮. F minor: B♮.
    expect(printed('#4q 5q', 'A-minor')).toEqual({ signs: ['#', null], midi: [75, 76] });
    expect(printed('b2q 1q', 'B-minor').signs).toEqual(['n', null]);
    expect(printed('#4q 5q', 'F-minor').signs).toEqual(['n', null]);
    expect(printed('#7q 1q', 'G#-minor').signs).toEqual(['##', null]);
    expect(printed('b2q 1q', 'Ab-minor').signs).toEqual(['bb', null]);
  });

  it('lasts for the measure and is cancelled when the plain note returns', () => {
    expect(printed('#4q #4q 4q 4q | 4q', 'A-minor').signs).toEqual(['#', null, 'n', null, null]);
    expect(printed('#4q | 4q #4q', 'A-minor').signs).toEqual(['#', null, '#']);
  });

  it('songs stay in their scale', () => {
    for (const m of MELODIES.filter((x) => !x.home)) {
      expect(m.lines.flat(2).every((s) => s.alter === 0), m.title).toBe(true);
    }
  });
});

describe('rhythm', () => {
  const all = MELODIES.map((m) => [m.title, m] as const);
  const lengthOf = (measure: readonly Parameters<typeof signLength>[0][]) =>
    measure.reduce((total, sign) => total + signLength(sign), 0);

  it.each(all)('%s fills every measure', (_, { lines, meter: [beats, unit] }) => {
    const full = (beats * 4) / unit;
    const measures = lines.flat().map(lengthOf);
    const pickup = measures[0] < full ? measures.shift()! : 0;
    // A pickup is taken out of the last measure.
    expect(measures.pop()).toBe(full - pickup);
    for (const length of measures) expect(length).toBe(full);
  });

  it.each(all)('%s only ties notes of the same pitch', (_, { lines }) => {
    const signs = lines.flat(2);
    signs.forEach((sign, i) => {
      if (!sign.tied) return;
      expect(sign.step).not.toBeNull();
      expect(signs[i + 1]?.step).toBe(sign.step);
    });
  });

  it('plays tied noteheads as one note', () => {
    const tune = { ...melodyById('swan-lake'), lines: [parseLine('1h~ 1e rq 2e.')] };
    const { notes, lines } = melodyExercise(tune, keyById('A-minor'));
    expect(notes).toMatchObject([
      { midi: 69, start: 0, length: 2.5 },
      { midi: 71, start: 3.5, length: 0.75 },
    ]);
    expect(lines[0][0].map((s) => s.note)).toEqual([0, 0, null, 1]);
  });

  it('gives random notes no meter', () => {
    expect(randomExercise(keyById('C-major')).meter).toBeNull();
  });
});

describe('melodies match published notation', () => {
  it('covers every tune', () => {
    expect(Object.keys(PUBLISHED).sort()).toEqual(MELODIES.map((m) => m.id).sort());
  });

  it.each(Object.entries(PUBLISHED))('%s', (id, [keyId, source]) => {
    const published = source.trim().split(/\s+/).map((entry) => entry.split(':'));
    const pitches = published.map(([name]) => midi(name));
    const { notes } = melodyExercise(melodyById(id), keyById(keyId));

    // The octave may differ, so compare intervals plus the first pitch class.
    expect(notes.map((n) => n.midi - notes[0].midi)).toEqual(pitches.map((p) => p - pitches[0]));
    expect(notes[0].midi % 12).toBe(pitches[0] % 12);

    let time = notes[0].start;
    const starts = published.map(([, length]) => (time += Number(length)) - Number(length));
    expect(notes.map((n) => n.start)).toEqual(starts);
  });
});
