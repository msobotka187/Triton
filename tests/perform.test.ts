import { describe, expect, it } from 'vitest';
import { gradeOf, hardest, Performance, review } from '../src/perform';
import { partsOf } from '../src/rating';
import type { ScoreNote } from '../src/score';

/** At 120 bpm. */
const QUARTER = 0.5;
/** Two bars of 4/4: the melody in quarter notes, and a chord at the start of each. */
const TUNE = [[72, 48, 52, 55], [74], [76], [77], [79, 43, 47, 50], [77], [76], [74]];

type Strike = [midi: number, seconds: number];

function perform(strikes: Strike[], { tune = TUNE, from = 0, until = Infinity } = {}) {
  const chords = tune.map(([melody, ...left], start) => ({
    start,
    notes: [{ ids: ['right'], midi: melody }, ...left.map((midi) => ({ ids: ['left'], midi }))] as ScoreNote[],
  }));
  const bars = Array.from({ length: Math.ceil(tune.length / 4) }, (_, i) => ({ written: i, start: i * 4 }));
  const clicks = Array.from({ length: bars.length * 4 }, (_, at) => ({ at, stressed: at % 4 === 0 }));
  const parts = partsOf(chords, ({ ids }) => ids[0] === 'right', { bars, clicks }, bars.map(() => 0));
  const performance = new Performance(tune.map((keys, start) => ({ start, keys })), from);
  const chord = strikes.map(([midi, seconds]) => {
    performance.reach(seconds / QUARTER, QUARTER);
    return performance.strike(midi, seconds / QUARTER, QUARTER);
  });
  performance.reach(until / QUARTER, QUARTER);
  return { performance, chord, marks: performance.read().marks, extras: performance.read().extras, review: review(performance, parts) };
}

/** As written, with every chord so many seconds late. */
const played = (late: (chord: number) => number = () => 0, tune = TUNE): Strike[] =>
  tune.flatMap((keys, i) => keys.map((midi): Strike => [midi, i * QUARTER + late(i)]));

describe('a performance', () => {
  it('is perfect as written', () => {
    const { review } = perform(played());
    expect(review).toMatchObject({ total: 100, melody: { score: 100 }, chords: { score: 100 }, rhythm: { score: 100 }, mostly: 'inTime' });
    expect([...review.bars]).toEqual([[0, 100], [1, 100]]);
    expect(hardest(review.bars)).toEqual([]);
  });

  it('forgives what nobody hears', () => {
    expect(perform(played((i) => (i % 2 ? 0.06 : -0.06))).review).toMatchObject({ total: 100, mostly: 'inTime' });
  });

  it('shows single notes that are early or late', () => {
    const { performance, review } = perform(played((i) => (i === 2 ? 0.2 : i === 5 ? -0.2 : 0)));
    expect(performance.timing.get(2)).toBeCloseTo(0.2);
    expect(performance.timing.get(5)).toBeCloseTo(-0.2);
    expect(Object.fromEntries(review.rhythm.outcomes)).toEqual({ onTime: 6, late: 1, early: 1 });
    expect(review.melody.score).toBe(100);
    expect(review.rhythm.score).toBe(87);
  });

  it('costs little to be late all the time, as the speakers may be', () => {
    const long = Array.from({ length: 6 }, () => TUNE).flat();
    const { review, performance } = perform(played(() => 0.2, long), { tune: long });
    expect(performance.lean).toBeCloseTo(0.18, 1);
    expect(review.mostly).toBe('late');
    expect(review.melody.score).toBe(100);
    expect(review.rhythm.score).toBeGreaterThanOrEqual(85);
  });

  it('counts a broken chord by its closest key', () => {
    const { review } = perform([[48, 0], [52, 0.1], [55, 0.2], [72, 0.3], ...played().slice(4)]);
    expect(review.rhythm.score).toBe(100);
    expect(review.chords.score).toBe(100);
  });

  it('goes on without the player', () => {
    const { marks, review } = perform(played().slice(0, 4));
    expect(marks.get('0:72')).toEqual({ right: true });
    expect(marks.get('7:74')).toEqual({ right: false });
    expect(review.melody.score).toBe(12);
    expect(review.chords.score).toBe(50);
    // One note in time does not make a good rhythm.
    expect(review).toMatchObject({ total: 23, rhythm: { score: 100 }, mostly: null });
  });

  it('knows nothing yet of what has not come', () => {
    const { marks, review } = perform(played().slice(0, 7), { until: 3 * QUARTER });
    expect(marks.has('3:77')).toBe(true);
    expect(marks.has('4:79')).toBe(false);
    expect([...review.bars.keys()]).toEqual([0]);
  });

  it('puts a wrong key in place of the note that is due', () => {
    const { marks, chord } = perform([...played().slice(0, 4), [75, 0.52]], { until: 0.6 });
    expect(chord.at(-1)).toBeNull();
    expect(marks.get('1:74')).toEqual({ right: false, played: 75 });
  });

  it('lets a note be corrected in time', () => {
    const { marks, extras, review } = perform([[72, 0], [48, 0], [52, 0], [55, 0], [75, 0.5], [74, 0.65], ...played().slice(5)]);
    expect(marks.get('1:74')).toEqual({ right: true });
    expect(extras.get(1)).toEqual([75]);
    expect(Object.fromEntries(review.melody.outcomes)).toEqual({ right: 7, corrected: 1 });
  });

  it('does not count the right note at another time', () => {
    const slow: Strike[] = [[72, 0], [74, 1.1]];
    const performance = new Performance([{ start: 0, keys: [72] }, { start: 1, keys: [74] }], 0);
    for (const [midi, seconds] of slow) performance.strike(midi, seconds, 0.6);
    performance.reach(5, 0.6);
    expect(performance.read().marks.get('1:74')).toEqual({ right: true });
    const later = new Performance([{ start: 0, keys: [72] }, { start: 1, keys: [74] }], 0);
    expect(later.strike(74, 2, 0.6)).toBeNull();
  });

  it('keeps repeated notes in order', () => {
    const same = Array.from({ length: 8 }, () => [60]);
    const { marks, review } = perform(played(() => 0.22, same), { tune: same });
    expect([...marks.values()].every(({ right }) => right)).toBe(true);
    expect(review.melody.score).toBe(100);
  });

  it('finds its way when one of several repeated notes is left out', () => {
    const same = Array.from({ length: 8 }, () => [60]);
    const { marks } = perform(played(() => 0, same).filter((_, i) => i !== 3), { tune: same });
    expect([...marks].filter(([, { right }]) => !right).map(([spot]) => spot)).toEqual(['3:60']);
  });

  it('ignores what is played while it counts in', () => {
    const { chord, performance } = perform([[60, -1.5], [72, -0.8]], { until: -0.5 });
    expect(chord).toEqual([undefined, undefined]);
    expect(performance.empty).toBe(true);
  });

  it('can begin in the middle', () => {
    const { marks, review } = perform(played().slice(7), { from: 4 });
    expect([...marks.keys()][0]).toBe('4:79');
    expect(review).toMatchObject({ total: 100 });
    expect([...review.bars.keys()]).toEqual([1]);
  });

  it('names the worst bars in their order', () => {
    expect(hardest(new Map([[0, 100], [3, 60], [5, 90], [9, 40], [11, 96]]))).toEqual([3, 9]);
    expect([95, 94, 84].map(gradeOf)).toEqual(['good', 'fair', 'bad']);
  });
});
