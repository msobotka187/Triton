import { describe, expect, it } from 'vitest';
import { Corrector, Listener, type Follower } from '../src/follow';
import { partsOf, rate, rateChord, scaleOf, type Parts } from '../src/rating';
import type { ScoreNote } from '../src/score';

const D = scaleOf(2);
const C = scaleOf(0);
const F_SHARP_MAJ7 = [42, 46, 49, 53];
const D_MAJOR = [50, 54, 57];
const D7 = [50, 54, 57, 60];

describe('chords', () => {
  it.each([
    ['as written', D_MAJOR, [50, 54, 57], 'right'],
    ['laid out otherwise', D_MAJOR, [38, 57, 62, 66], 'right'],
    ['F♯ for F♯maj7', F_SHARP_MAJ7, [42, 46, 49], 'simpler'],
    ['D for D7', D7, D_MAJOR, 'seventh'],
    ['with an E', D_MAJOR, [50, 52, 54, 57], 'extra'],
    ['only D and A', D_MAJOR, [50, 57], 'third'],
    ['D over F♯', D_MAJOR, [42, 50, 57], 'bass'],
    ['D over E', D_MAJOR, [40, 50, 54, 57], 'bass'],
    ['a key beside it', D_MAJOR, [50, 54, 56], 'slip'],
    ['one key too many by accident', D_MAJOR, [50, 54, 56, 57], 'slip'],
    ['Bm for D', D_MAJOR, [47, 50, 54], 'fits'],
    ['Dm for D', D_MAJOR, [50, 53, 57], 'quality'],
    ['Em for D', D_MAJOR, [52, 55, 59], 'other'],
    ['E♭ for D', D_MAJOR, [51, 55, 58], 'unrelated'],
    ['one note of it', D_MAJOR, [50], 'part'],
    ['nothing', D_MAJOR, [], 'missed'],
  ])('%s', (_, sheet, played, outcome) => {
    expect(rateChord(sheet, played, D)).toBe(outcome);
  });

  it('knows the scales', () => {
    expect([...scaleOf(-1)].sort((a, b) => a - b)).toEqual([0, 2, 4, 5, 7, 9, 10]);
    expect([...D].sort((a, b) => a - b)).toEqual([1, 2, 4, 6, 7, 9, 11]);
    expect(C.has(6)).toBe(false);
  });
});

/** One bar of 4/4 for every four moments, a quarter note apart. The first key is the melody, the others the left hand. */
function sheet(moments: (number | null)[][]) {
  const chords = moments.map(([melody, ...left], start) => ({
    start,
    notes: [
      ...(melody === null ? [] : [{ ids: ['right'], midi: melody! }]),
      ...left.map((midi) => ({ ids: ['left'], midi: midi! })),
    ] as ScoreNote[],
  }));
  const bars = Array.from({ length: Math.ceil(moments.length / 4) }, (_, i) => ({ written: i, start: i * 4 }));
  const clicks = Array.from({ length: bars.length * 4 }, (_, at) => ({ at, stressed: at % 4 === 0 }));
  const parts = partsOf(chords, ({ ids }) => ids[0] === 'right', { bars, clicks }, bars.map(() => 0));
  return { parts, keys: chords.map(({ notes }) => [...new Set(notes.map(({ midi }) => midi))]) };
}
function play(follower: Follower, parts: Parts, keys: number[][], waits = false) {
  keys.forEach((group, i) => group.forEach((key, n) => follower.strike(key, i * 500 + n * 10)));
  const { melody, chords } = rate(parts, follower.marks, follower.extras, waits);
  return { melody: [melody.score, Object.fromEntries(melody.outcomes)], chords: [chords.score, Object.fromEntries(chords.outcomes)] };
}
const TUNE = [[72, 48, 52, 55], [74], [76, 53, 57, 60], [77], [79, 43, 47, 50], [77], [76, 48, 52, 55], [74]];

describe('a sheet', () => {
  it('has a melody and chords', () => {
    const { parts } = sheet([[72, 48], [74, 52], [76, 55], [77, 60], [79, 48, 52, 55], [77, 53, 57, 60], [76], [null, 48]]);
    expect(parts.melody.map(({ keys }) => keys[0][1])).toEqual([72, 74, 76, 77, 79, 77, 76]);
    // Broken chords last half a bar, struck ones until the next.
    expect(parts.chords.map(({ keys }) => keys.map(([, midi]) => midi))).toEqual([[48, 52], [55, 60], [48, 52, 55], [53, 57, 60], [48]]);
  });

  it('rates nothing before anything is played', () => {
    const { parts, keys } = sheet(TUNE);
    expect(play(new Listener(keys, 0), parts, [])).toEqual({ melody: [null, {}], chords: [null, {}] });
  });

  it('is perfect when played as written, whichever way it is practised', () => {
    const { parts, keys } = sheet(TUNE);
    const all = { melody: [100, { right: 8 }], chords: [100, { right: 4 }] };
    expect(play(new Listener(keys, 0), parts, TUNE)).toEqual(all);
    expect(play(new Corrector(keys, 0), parts, TUNE, true)).toEqual(all);
  });

  it('counts the first attempt when it waits', () => {
    const { parts, keys } = sheet(TUNE);
    const played = [[72, 48, 51, 52, 55], [75, 73, 74], [76, 53, 57, 60], [65, 77], [79, 43, 47, 50], [78, 77]];
    expect(play(new Corrector(keys, 0), parts, played, true)).toEqual({
      melody: [80, { right: 3, corrected: 1, octave: 1, wrong: 1 }],
      chords: [78, { quality: 1, right: 2 }],
    });
  });

  it('allows some variation of the melody in free play', () => {
    const { parts, keys } = sheet(TUNE);
    const one = TUNE.map((group, i) => (i === 1 ? [76] : group));
    expect(play(new Listener(keys, 0), parts, one).melody).toEqual([97, { right: 7, varied: 1 }]);
    const outside = TUNE.map((group, i) => (i === 1 ? [73] : group));
    expect(play(new Listener(keys, 0), parts, outside).melody).toEqual([90, { right: 7, wrong: 1 }]);
    const out = TUNE.map((group, i) => (i === 4 ? group.slice(1) : group));
    expect(play(new Listener(keys, 0), parts, out).melody).toEqual([87, { right: 7, missed: 1 }]);
  });

  it('rates simpler chords in free play', () => {
    const { parts, keys } = sheet([[72, 43, 47, 50, 53], [74], [76, 48, 52, 55], [72]]);
    expect(play(new Listener(keys, 0), parts, [[72, 43, 47, 50], [74], [76, 48, 55], [72]]).chords).toEqual([85, { seventh: 1, third: 1 }]);
  });
});
