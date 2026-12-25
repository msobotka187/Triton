/**
 * Rates what was played against a sheet: the melody note by note, and the
 * accompaniment chord by chord. How a chord is laid out or broken up does not
 * matter, only which notes it has. For the rhythm of a performance, see perform.ts.
 */
import { spot, type Mark, type Marks } from './follow';
import type { Score, ScoreNote } from './score';

/** What each outcome counts, in percent. */
export const MELODY = {
  right: 100,
  octave: 90,
  /** Another note of the scale, as long as there are not many. */
  varied: 80,
  corrected: 70,
  wrong: 20,
  missed: 0,
} as const;

export const CHORDS = {
  right: 100,
  /** A hard chord without the notes that make it one, such as F♯ for F♯maj7. */
  simpler: 95,
  /** D for D7. */
  seventh: 90,
  /** One more note, from the scale. */
  extra: 85,
  /** Major or minor cannot be told. */
  third: 80,
  bass: 70,
  /** A key beside the right one. */
  slip: 70,
  /** Another chord of the scale that shares two notes, such as Bm for D. */
  fits: 50,
  part: 50,
  /** Minor for major, or the other way round. */
  quality: 35,
  /** Something else from the scale. */
  other: 20,
  unrelated: 0,
  missed: 0,
} as const;

export type MelodyOutcome = keyof typeof MELODY;
export type ChordOutcome = keyof typeof CHORDS;

/** One melody note in so many may be varied in each bar, but always one. */
const VARIED = 4;
/** Keys too many count for the melody if they are this close to it, in semitones. */
const NEAR = 12;
/** Differences in time that are only rounding, in quarter notes. */
const NOTHING = 0.001;

const pitch = (midi: number) => midi % 12;
const pitches = (keys: readonly number[]) => new Set(keys.map(pitch));

/** The notes of the scale with so many sharps, or flats below 0. */
export const scaleOf = (fifths: number) => new Set([0, 2, 4, 5, 7, 9, 11].map((step) => (((step + fifths * 7) % 12) + 12) % 12));

/** The root of a chord, and its third if it has one. Null for notes that are no chord. */
function readChord(notes: ReadonlySet<number>, bass: number): { root: number; third: 3 | 4 | null; fifth: boolean } | null {
  let best = null;
  let most = 0;
  for (const root of notes) {
    const has = (step: number) => notes.has((root + step) % 12);
    const third = has(4) ? 4 : has(3) ? 3 : null;
    const fifth = has(7);
    if (!third && !fifth) continue;
    const fit = (third ? 3 : 0) + (fifth ? 2 : has(6) || has(8) ? 1 : 0) + (root === bass ? 2.5 : 0) + (has(10) || has(11) ? 0.5 : 0);
    if (fit <= most) continue;
    most = fit;
    best = { root, third, fifth: fifth || has(6) || has(8) } as const;
  }
  return best;
}

/** How the keys played compare with the chord in the sheet. Where several outcomes fit, the lowest counts. */
export function rateChord(sheet: readonly number[], played: readonly number[], scale: ReadonlySet<number>): ChordOutcome {
  if (!played.length) return 'missed';
  const [asked, found] = [pitches(sheet), pitches(played)];
  const missing = [...asked].filter((note) => !found.has(note));
  const extra = [...found].filter((note) => !asked.has(note));
  const shared = asked.size - missing.length;
  const bass = pitch(Math.min(...sheet));
  const wrongBass = bass !== pitch(Math.min(...played));
  const inScale = extra.every((note) => scale.has(note));

  if (!missing.length) {
    if (!inScale) return 'slip';
    return wrongBass ? 'bass' : extra.length ? 'extra' : 'right';
  }

  const chord = readChord(asked, bass);
  const third = chord?.third ? (chord.root + chord.third) % 12 : null;
  const hasRoot = chord !== null && found.has(chord.root);
  const hasThird = third !== null && found.has(third);

  if (!extra.length) {
    if (!chord || found.size < 2) return 'part';
    if (!hasRoot) return hasThird ? 'bass' : 'part';
    if (wrongBass) return 'bass';
    if (third !== null && !hasThird) return 'third';
    return chord.third === 4 && missing.includes((chord.root + 10) % 12) ? 'seventh' : 'simpler';
  }

  if (hasRoot && third !== null && !hasThird && found.has((chord!.root + 7 - chord!.third!) % 12)) return 'quality';
  const other = readChord(found, pitch(Math.min(...played)));
  if (inScale && shared >= 2 && other?.third && other.fifth) return 'fits';
  const apart = Math.abs(missing[0] - extra[0]);
  if (missing.length === 1 && extra.length === 1 && shared >= 2 && Math.min(apart, 12 - apart) <= 2) return 'slip';
  if (inScale) return shared >= 2 ? 'fits' : 'other';
  return hasRoot && hasThird ? 'part' : 'unrelated';
}

/** Notes struck together. */
interface Moment {
  start: number;
  notes: readonly ScoreNote[];
}

/** What is rated as one: a melody note, or an accompaniment chord with all moments that make it up. */
interface Part {
  /** Its place among the bars as they are played. */
  bar: number;
  scale: ReadonlySet<number>;
  /** Moments and keys. */
  keys: [moment: number, midi: number][];
}

export interface Parts {
  melody: Part[];
  chords: Part[];
  /** The melody note at each moment, and the chord that lasts there. */
  at: { melody?: Part; chord?: Part }[];
}

/** Where chords may change: at every bar, and in the middle of those with four beats or more. */
function windowsOf({ bars, clicks }: Pick<Score, 'bars' | 'clicks'>): number[] {
  return bars.flatMap(({ start }, i) => {
    const end = bars[i + 1]?.start ?? Infinity;
    const beats = clicks.filter(({ at }) => at >= start - NOTHING && at < end - NOTHING);
    // A pickup has no first beat, and is short.
    const halved = beats.length >= 4 && beats.length % 2 === 0 && beats[0].stressed;
    return halved ? [start, beats[beats.length / 2].at] : [start];
  });
}

/**
 * Splits a sheet into what is rated. The melody is the highest note of the right
 * hand. Everything else is accompaniment: a broken chord counts as one until the
 * middle or the end of the bar, or until another chord is struck.
 *
 * @param signatures the key signature of every written bar
 */
export function partsOf(
  moments: readonly Moment[],
  isRight: (note: ScoreNote) => boolean,
  score: Pick<Score, 'bars' | 'clicks'>,
  signatures: readonly number[],
): Parts {
  const parts: Parts = { melody: [], chords: [], at: [] };
  const windows = windowsOf(score);
  const written = new Map<number, Set<number>>();
  const bars = moments.map(({ start }) => Math.max(0, score.bars.findLastIndex((bar) => bar.start <= start + NOTHING)));
  moments.forEach(({ notes }, i) => {
    // Notes that the sheet itself has there belong to the scale as well.
    const scale = written.get(bars[i]) ?? scaleOf(signatures[score.bars[bars[i]]?.written] ?? 0);
    for (const { midi } of notes) scale.add(pitch(midi));
    written.set(bars[i], scale);
  });

  let window = -1;
  let chord: Part | undefined;
  /** The notes struck at once in this chord, once there were some. */
  let struck: Set<number> | null = null;
  moments.forEach(({ start, notes }, i) => {
    const bar = bars[i];
    const scale = written.get(bar)!;
    const right = notes.filter(isRight).map(({ midi }) => midi);
    const melody = right.length ? Math.max(...right) : null;
    const rest = [...new Set(notes.map(({ midi }) => midi))].filter((midi) => midi !== melody);
    const here: Parts['at'][number] = {};
    if (melody !== null) {
      here.melody = { bar, scale, keys: [[i, melody]] };
      parts.melody.push(here.melody);
    }
    const now = windows.findLastIndex((from) => from <= start + NOTHING);
    if (now !== window) {
      window = now;
      chord = undefined;
      struck = null;
    }
    if (rest.length) {
      const together = pitches(rest);
      const block = together.size > 1;
      if (block && struck && [...together].some((note) => !struck!.has(note))) chord = undefined;
      if (!chord) {
        chord = { bar, scale, keys: [] };
        parts.chords.push(chord);
        struck = null;
      }
      if (block) struck = new Set([...(struck ?? []), ...together]);
      chord.keys.push(...rest.map((midi): [number, number] => [i, midi]));
    }
    here.chord = chord;
    parts.at.push(here);
  });
  return parts;
}

export interface Rating<Outcome extends string> {
  /** In percent, or null if nothing was played yet. */
  score: number | null;
  /** How often each outcome came up. */
  outcomes: Map<Outcome, number>;
}

function sumUp<Outcome extends string>(outcomes: readonly Outcome[], counts: Record<Outcome, number>): Rating<Outcome> {
  const times = new Map<Outcome, number>();
  for (const outcome of outcomes) times.set(outcome, (times.get(outcome) ?? 0) + 1);
  const sum = outcomes.reduce((total, outcome) => total + counts[outcome], 0);
  // Rounded down, so that 100 means everything.
  return { score: outcomes.length ? Math.floor(sum / outcomes.length) : null, outcomes: times };
}

/** Whether a wrong key stands for the note, rather than one that was left out. */
const instead = (mark: Mark | undefined) => (mark && !mark.right ? mark.played : undefined);

/**
 * @param extras keys that were too many, by moment
 * @param waits the sheet waited until every note was right. Then the first attempt counts.
 */
export function rate(
  parts: Parts,
  marks: Marks,
  extras: ReadonlyMap<number, readonly number[]>,
  waits: boolean,
): { melody: Rating<MelodyOutcome>; chords: Rating<ChordOutcome> } {
  const besides = new Map<Part, number[]>();
  for (const [moment, keys] of extras) {
    const { melody, chord } = parts.at[moment] ?? {};
    const own = chord?.keys.filter(([i]) => i === moment).map(([, midi]) => midi) ?? [];
    for (const key of keys) {
      const far = melody ? Math.abs(key - melody.keys[0][1]) : Infinity;
      const part = far <= NEAR && own.every((midi) => Math.abs(key - midi) > far) ? melody : (chord ?? melody);
      if (part) besides.set(part, [...(besides.get(part) ?? []), key]);
    }
  }

  const inBar = new Map<number, number>();
  for (const { bar } of parts.melody) inBar.set(bar, (inBar.get(bar) ?? 0) + 1);
  const varied = new Map<number, number>();
  const melody = parts.melody.flatMap((part): MelodyOutcome[] => {
    const { bar, scale, keys } = part;
    const [[moment, midi]] = keys;
    const mark = marks.get(spot(moment, midi));
    if (!mark) return [];
    const more = besides.get(part) ?? [];
    // Quick notes around the right one are fine if they fit.
    if (mark.right) return [more.every((key) => scale.has(pitch(key))) ? 'right' : 'corrected'];
    if (mark.played === undefined) return ['missed'];
    if (pitch(mark.played) === pitch(midi)) return ['octave'];
    if (waits) return [more.length ? 'wrong' : 'corrected'];
    const before = varied.get(bar) ?? 0;
    if (!scale.has(pitch(mark.played)) || before >= Math.max(1, Math.round(inBar.get(bar)! / VARIED))) return ['wrong'];
    varied.set(bar, before + 1);
    return ['varied'];
  });

  const chords = parts.chords.flatMap((part): ChordOutcome[] => {
    const found = part.keys.map(([moment, midi]) => ({ midi, mark: marks.get(spot(moment, midi)) }));
    // Not finished, or begun in the middle.
    if (found.some(({ mark }) => !mark)) return [];
    const played = found.flatMap(({ midi, mark }) => (mark!.right ? midi : (instead(mark) ?? [])));
    if (!waits) played.push(...(besides.get(part) ?? []));
    return [rateChord(part.keys.map(([, midi]) => midi), played, part.scale)];
  });
  return { melody: sumUp(melody, MELODY), chords: sumUp(chords, CHORDS) };
}
