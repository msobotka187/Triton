/**
 * Judges a performance: the sheet keeps its tempo, so a key belongs to the note
 * that is due when it is struck. Rates how well the rhythm was kept as well.
 */
import { nearest, spot, type Chord, type Extras, type Mark, type Marks } from './follow';
import { rate, type Parts, type Rating, type rate as Rate } from './rating';

/** A key counts for a note this long before and after it is due, in seconds. */
export const WINDOW = 0.4;
/** This far off, nobody hears a difference. */
const TIGHT = 0.07;
/** From here on, a note is shown as early or late. */
const OFF = 0.1;
/** What is this much further off than `TIGHT` counts nothing. */
const LOOSE = 0.25;
/** Being early or late all the time, by up to this much, costs nothing. */
const STEADY = 0.05;
/** After that it costs so many percent for each second, up to a limit, as the speakers can be the reason. */
const LEAN_COST = 60;
const MOST_LEAN = 10;
/** A few notes do not yet say whether the player is early or late all the time. */
const FEW = 4;

/** What each part counts in the total. */
const WEIGHTS = { melody: 0.45, chords: 0.3, rhythm: 0.25 } as const;

/** From these on, in percent, a bar went well or fairly well. */
const GOOD = 95;
const FAIR = 85;
/** The result names so many bars at most. */
const HARDEST = 2;

export type RhythmOutcome = 'onTime' | 'early' | 'late';
export type Grade = 'good' | 'fair' | 'bad';

export const gradeOf = (score: number): Grade => (score >= GOOD ? 'good' : score >= FAIR ? 'fair' : 'bad');

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** What was struck at one chord. */
interface Struck {
  /** By key, how late it was in seconds. Below 0 it was early. */
  right: Map<number, number>;
  wrong: number[];
}

export class Performance {
  private readonly struck = new Map<number, Struck>();
  /** Every chord that is due before this one is over. */
  private over: number;
  /** How late the player is all the time, in seconds. Below 0 they are early. */
  lean = 0;

  /**
   * @param chords the keys to strike together, and when, in quarter notes
   * @param from the first chord that is performed
   */
  constructor(
    private readonly chords: readonly { start: number; keys: Chord }[],
    private readonly from: number,
  ) {
    this.over = from;
  }

  /**
   * A key was struck.
   *
   * @param at the place of the sheet, in quarter notes
   * @param quarter how long a quarter note takes, in seconds
   * @returns the chord it belongs to, or null if it is wrong. Undefined before the first chord, where nothing counts.
   */
  strike(midi: number, at: number, quarter: number): number | null | undefined {
    const { chords, from, lean } = this;
    const late = (chord: number) => (at - chords[chord].start) * quarter;
    const far = (chord: number) => Math.abs(late(chord) - lean);
    const near: number[] = [];
    for (let i = from; i < chords.length && late(i) - lean >= -WINDOW; i++) if (far(i) <= WINDOW) near.push(i);

    let due: number | undefined;
    for (const chord of near) {
      if (!chords[chord].keys.includes(midi) || this.struck.get(chord)?.right.has(midi)) continue;
      // Repeated notes are played in order, unless a later one fits much better.
      if (due === undefined || far(chord) * 2 < far(due)) due = chord;
    }
    if (due !== undefined) {
      this.at(due).right.set(midi, late(due));
      this.findLean();
      return due;
    }

    if (!near.length && (!chords[from] || late(from) < 0)) return undefined;
    // In place of a note that is still missing, if there is one.
    const open = near.filter((chord) => {
      const { right, wrong } = this.struck.get(chord) ?? { right: new Map(), wrong: [] };
      return right.size + wrong.length < chords[chord].keys.length;
    });
    const all = open.length ? open : near.length ? near : chords.map((_, i) => i).slice(from);
    this.at(all.reduce((a, b) => (far(b) < far(a) ? b : a))).wrong.push(midi);
    return null;
  }

  /** The sheet has reached this place. What was not played by now is left out. */
  reach(at: number, quarter: number) {
    const { chords, lean } = this;
    while (this.over < chords.length && (at - chords[this.over].start) * quarter - lean > WINDOW) this.over++;
  }

  private at(chord: number): Struck {
    const struck = this.struck.get(chord) ?? { right: new Map(), wrong: [] };
    this.struck.set(chord, struck);
    return struck;
  }

  private findLean() {
    const late = [...this.struck.values()].flatMap(({ right }) => (right.size ? [median([...right.values()])] : []));
    this.lean = (median(late) * late.length) / (late.length + FEW);
  }

  /** How many chords are over, or were played at least in part. */
  get count() {
    return [...this.struck.keys()].filter((chord) => chord >= this.over).length + this.over - this.from;
  }

  /** Nothing right was played, nor anything wrong. */
  get empty() {
    return !this.struck.size;
  }

  read(): { marks: Marks; extras: Extras } {
    const { chords, from, struck, over } = this;
    const marks = new Map<string, Mark>();
    const extras = new Map<number, readonly number[]>();
    for (let i = from; i < chords.length; i++) {
      const here = struck.get(i);
      if (!here && i >= over) continue;
      const open = chords[i].keys.filter((key) => !here?.right.has(key));
      for (const key of here?.right.keys() ?? []) marks.set(spot(i, key), { right: true });
      const more: number[] = [];
      for (const played of here?.wrong ?? []) {
        if (!open.length) {
          more.push(played);
          continue;
        }
        const [meant] = open.splice(open.indexOf(nearest(open, played)), 1);
        marks.set(spot(i, meant), { right: false, played });
      }
      if (more.length) extras.set(i, more);
      if (i < over) for (const key of open) marks.set(spot(i, key), { right: false });
    }
    return { marks, extras };
  }

  /**
   * How late each chord was, apart from what the player is all the time. Of a
   * broken chord, the key that was closest counts.
   */
  get timing(): Map<number, number> {
    const timing = new Map<number, number>();
    for (const [chord, { right }] of this.struck) {
      if (!right.size) continue;
      const off = [...right.values()].map((late) => late - this.lean);
      timing.set(chord, off.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a)));
    }
    return timing;
  }
}

export const timed = (late: number): RhythmOutcome => (Math.abs(late) <= OFF ? 'onTime' : late < 0 ? 'early' : 'late');

function rateRhythm(timing: readonly number[], lean: number): Rating<RhythmOutcome> {
  const outcomes = new Map<RhythmOutcome, number>();
  for (const late of timing) outcomes.set(timed(late), (outcomes.get(timed(late)) ?? 0) + 1);
  if (!timing.length) return { score: null, outcomes };
  const points = timing.map((late) => 100 * Math.min(1, Math.max(0, 1 - (Math.abs(late) - TIGHT) / LOOSE)));
  const cost = Math.min(MOST_LEAN, Math.max(0, Math.abs(lean) - STEADY) * LEAN_COST);
  const score = points.reduce((a, b) => a + b, 0) / points.length - cost;
  return { score: Math.floor(Math.max(0, score) + 1e-6), outcomes };
}

/** Parts that the sheet does not have count nothing. */
function totalOf(scores: Record<keyof typeof WEIGHTS, number | null>): number | null {
  let [sum, weights] = [0, 0];
  for (const part of Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]) {
    const score = scores[part];
    if (score === null) continue;
    sum += score * WEIGHTS[part];
    weights += WEIGHTS[part];
  }
  return weights ? Math.floor(sum / weights + 1e-6) : null;
}

export interface Review extends ReturnType<typeof Rate> {
  rhythm: Rating<RhythmOutcome>;
  /** In percent. Null as long as no note or chord is done. */
  total: number | null;
  /** The score of every bar that was performed, by its place among the bars as they are played. */
  bars: Map<number, number>;
  /** How the player mostly was, if anything stands out. */
  mostly: 'early' | 'late' | 'both' | 'inTime' | null;
}

export function review(performance: Performance, parts: Parts): Review {
  const { marks, extras } = performance.read();
  const { timing, lean } = performance;
  const rhythm = rateRhythm([...timing.values()], lean);
  const all = rate(parts, marks, extras, false);

  const inBar = new Map<number, { melody: Parts['melody']; chords: Parts['chords']; late: number[] }>();
  const bar = (n: number) => {
    const found = inBar.get(n) ?? { melody: [], chords: [], late: [] };
    inBar.set(n, found);
    return found;
  };
  for (const part of parts.melody) bar(part.bar).melody.push(part);
  for (const part of parts.chords) bar(part.bar).chords.push(part);
  for (const [chord, late] of timing) {
    const { melody, chord: along } = parts.at[chord];
    bar((melody ?? along)!.bar).late.push(late);
  }
  const bars = new Map<number, number>();
  for (const [n, { melody, chords, late }] of inBar) {
    const rated = rate({ melody, chords, at: parts.at }, marks, extras, false);
    // What the player is all the time is no fault of a single bar.
    const own = { melody: rated.melody.score, chords: rated.chords.score, rhythm: rateRhythm(late, 0).score };
    const score = own.melody === null && own.chords === null ? null : totalOf(own);
    if (score !== null) bars.set(n, score);
  }

  const early = rhythm.outcomes.get('early') ?? 0;
  const later = rhythm.outcomes.get('late') ?? 0;
  const often = (one: number, other: number) => one >= 3 && one >= 2 * other;
  // Two notes in time among many left out are no good rhythm.
  const share = performance.count ? timing.size / performance.count : 0;
  let mostly: Review['mostly'] = null;
  if (rhythm.score !== null && share >= 0.5) {
    if (lean < -STEADY || (lean <= STEADY && often(early, later))) mostly = 'early';
    else if (lean > STEADY || often(later, early)) mostly = 'late';
    else if (early && later && rhythm.score < 90) mostly = 'both';
    else if (rhythm.score >= 90) mostly = 'inTime';
  }
  const done = all.melody.score !== null || all.chords.score !== null;
  const kept = rhythm.score === null ? null : rhythm.score * share;
  const total = done ? totalOf({ melody: all.melody.score, chords: all.chords.score, rhythm: kept }) : null;
  return { ...all, rhythm, total, bars, mostly };
}

/** The bars that went worst, in the order of the sheet. Those that went well are left out. */
export function hardest(bars: ReadonlyMap<number, number>): number[] {
  return [...bars]
    .filter(([, score]) => gradeOf(score) !== 'good')
    .sort((a, b) => a[1] - b[1] || a[0] - b[0])
    .slice(0, HARDEST)
    .map(([bar]) => bar)
    .sort((a, b) => a - b);
}
