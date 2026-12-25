/** Follows a player through a sheet: which note is next, and which were right. */

/** Keys to strike together. */
export type Chord = readonly number[];

export interface Mark {
  right: boolean;
  /** What was struck instead. Missing if the note was left out. */
  played?: number;
}

/** By one key of one chord, as `chord:key`. */
export type Marks = ReadonlyMap<string, Mark>;
export const spot = (chord: number, midi: number) => `${chord}:${midi}`;

export interface Follower {
  /** A key was struck, at this time in ms. Returns the chord it is a right key of, or null. */
  strike(midi: number, time: number): number | null;
  /** The chord that comes next and what is left of it to play. Null after the last one. */
  readonly next: { chord: number; keys: Chord } | null;
  /** The notes that are done with. */
  readonly marks: Marks;
  /** Keys too many, which stand for no note, by the chord they were struck at. */
  readonly extras: Extras;
}

export type Extras = ReadonlyMap<number, readonly number[]>;

/** Of these keys, the one next to `midi`. */
export const nearest = (keys: Chord, midi: number) =>
  keys.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a));

/** Waits at every chord until all its keys were struck, in any order. */
export class Corrector implements Follower {
  private struck = new Set<number>();
  readonly marks = new Map<string, Mark>();
  readonly extras = new Map<number, number[]>();

  constructor(
    private readonly chords: readonly Chord[],
    private at: number,
  ) {}

  strike(midi: number): number | null {
    const { next, struck, at } = this;
    if (!next) return null;
    if (struck.has(midi)) return at;
    if (!next.keys.includes(midi)) {
      // The first attempt counts.
      const meant = spot(at, nearest(next.keys, midi));
      if (!this.marks.has(meant)) this.marks.set(meant, { right: false, played: midi });
      else this.extras.set(at, [...(this.extras.get(at) ?? []), midi]);
      return null;
    }
    struck.add(midi);
    if (!this.marks.has(spot(at, midi))) this.marks.set(spot(at, midi), { right: true });
    if (struck.size === this.chords[this.at].length) {
      this.at++;
      struck.clear();
    }
    return at;
  }

  get next() {
    const chord = this.chords[this.at];
    return chord ? { chord: this.at, keys: chord.filter((key) => !this.struck.has(key)) } : null;
  }
}

// What each departure from the sheet costs. The cheapest explanation of all that was played is taken.

/** A key too many. */
const EXTRA = 1;
/** A wrong key in place of the next right one. */
const REPLACED = 1.2;
/** A chord left out, and each one more after it. More than a wrong key, so that it takes a second key to believe it. */
const SKIPPED = 1.3;
const MORE_SKIPPED = 0.4;
/** Most of a chord left out. Playing just the melody is no reason to lose the place. */
const PARTIAL = 0.5;
/** Going on from anywhere else, as when a passage is repeated. */
const JUMP = 4;
/** A key of the chord before, when the hands are not quite together. */
const LATE = 0.2;
/** A wrong key is shown in place of the next right one until it turns out to be one too many. */
const DOUBT = 0.4;
/** Keys struck within this time, in ms, are meant to be together. */
const TOGETHER = 90;

/** One struck key, as explained by one of the ways through the sheet. */
interface Step {
  before: Step | null;
  chord: number;
  key: number;
  kind: 'right' | 'late' | 'wrong';
  /** The player came here from somewhere else, and left nothing out on the way. */
  jumped: boolean;
}

/** One way to explain what was played so far. */
interface Way {
  cost: number;
  /** The chord reached. */
  chord: number;
  struck: readonly number[];
  /** The last key was one too many, though it may still replace the next one. */
  doubtful: boolean;
  /** Wrong keys that stand for missing ones. */
  wrong: number;
  /** Keys of the chord before that were left out so far. */
  missed: readonly number[];
  last: Step | null;
}

/**
 * Never waits. Goes on whatever is played, and finds the place again after notes
 * that were left out, added or repeated. So a mark can still change a little later.
 */
export class Listener implements Follower {
  private ways: Way[];
  private best: Way;
  /** What was worked out for the last step, as it is asked for more than once. */
  private told: { last: Step | null; marks: Marks; extras: Extras } | null = null;
  private time = -Infinity;

  constructor(
    private readonly chords: readonly Chord[],
    private readonly start: number,
  ) {
    this.best = { cost: 0, chord: start - 1, struck: chords[start - 1] ?? [], wrong: 0, missed: [], doubtful: false, last: null };
    this.ways = [this.best];
  }

  strike(midi: number, time: number): number | null {
    const { chords, ways } = this;
    const together = time - this.time < TOGETHER;
    this.time = time;
    const reached = new Map<number, Way>();
    const add = (way: Way) => {
      const other = reached.get(way.chord);
      if (!other || way.cost < other.cost) reached.set(way.chord, way);
    };
    const step = (way: Way, chord: number, kind: Step['kind'], jumped = false): Step => ({
      before: way.last,
      chord,
      key: midi,
      kind,
      jumped,
    });

    for (const way of ways) {
      const { cost, chord, struck, wrong, missed } = way;
      const keys = chords[chord] ?? [];
      if (keys.includes(midi) && !struck.includes(midi)) {
        add({ ...way, struck: [...struck, midi], doubtful: false, last: step(way, chord, 'right') });
      } else if (missed.includes(midi)) {
        const left = missed.filter((key) => key !== midi);
        add({ ...way, cost: cost + LATE, missed: left, doubtful: false, last: step(way, chord, 'late') });
      }
      // One key too many here, or in place of a right one: of this chord or of the next.
      const open = this.leftOf(way).length > wrong;
      add({
        ...way,
        cost: cost + (open ? REPLACED : EXTRA),
        wrong: wrong + 1,
        doubtful: !open && !together,
        last: step(way, chord, 'wrong'),
      });
      if (chord + 1 < chords.length) {
        add({
          cost: cost + this.leaving(way) + REPLACED,
          chord: chord + 1,
          struck: [],
          wrong: 1,
          missed: this.leftOf(way),
          doubtful: false,
          last: step(way, chord + 1, 'wrong'),
        });
      }
    }

    // On to any later chord that has this key, or back to any at all.
    // A wrong key struck together with this one belongs to the same chord, and was not one too many before it.
    const leaving = (way: Way) => way.cost + this.leaving(way) + (together && way.doubtful ? DOUBT : 0);
    const left = new Map(ways.map((way) => [way.chord, { way, cost: leaving(way) }]));
    const [cheapest] = [...left.values()].sort((a, b) => a.cost - b.cost);
    /** The cheapest way to have left out the chord before this one, and maybe more. */
    let gap: { way: Way; cost: number } | undefined;
    chords.forEach((keys, chord) => {
      const straight = left.get(chord - 1);
      const from = straight && (!gap || straight.cost <= gap.cost) ? straight : gap;
      if (keys.includes(midi)) {
        const far = Math.min(Math.abs(chord - cheapest.way.chord) / 1000, 0.5);
        const jump = cheapest.cost + JUMP + far;
        const jumped = !from || jump < from.cost;
        const { way, cost } = jumped ? { way: cheapest.way, cost: jump } : from!;
        const follows = !jumped && way.chord === chord - 1;
        add({
          cost,
          chord,
          struck: [midi],
          wrong: 0,
          missed: follows ? this.leftOf(way) : [],
          doubtful: false,
          last: step(way, chord, 'right', jumped),
        });
      }
      const longer = gap && gap.cost + MORE_SKIPPED;
      const begun = straight && straight.cost + SKIPPED;
      if (begun !== undefined && (longer === undefined || begun <= longer)) gap = { way: straight!.way, cost: begun };
      else if (gap) gap = { way: gap.way, cost: longer! };
    });

    const shown = ({ cost, doubtful }: Way) => cost + (doubtful ? DOUBT : 0);
    this.best = [...reached.values()].reduce((a, b) => (shown(b) < shown(a) ? b : a));
    const most = this.best.cost + JUMP + REPLACED;
    this.ways = [...reached.values()].filter(({ cost }) => cost <= most);
    const { kind, chord } = this.best.last!;
    return kind === 'wrong' ? null : kind === 'late' ? chord - 1 : chord;
  }

  private leftOf({ chord, struck }: Way) {
    return (this.chords[chord] ?? []).filter((key) => !struck.includes(key));
  }

  /** What it costs to go on from here, with some of the chord not played. */
  private leaving(way: Way) {
    const open = Math.max(0, this.leftOf(way).length - way.wrong);
    return open && (PARTIAL * open) / this.chords[way.chord].length;
  }

  get next() {
    const { best, chords } = this;
    const open = this.leftOf(best);
    if (open.length > best.wrong) return { chord: best.chord, keys: open };
    const chord = best.chord + 1;
    return chord < chords.length ? { chord, keys: chords[chord] } : null;
  }

  get marks(): Marks {
    return this.read().marks;
  }

  get extras(): Extras {
    return this.read().extras;
  }

  private read() {
    const { chords } = this;
    if (this.told?.last === this.best.last) return this.told;
    const steps: Step[] = [];
    for (let step = this.best.last; step; step = step.before) steps.push(step);
    const marks = new Map<string, Mark>();
    const extras = new Map<number, number[]>();
    /** Wrong keys struck at the current chord. */
    let wrong: number[] = [];
    const missed = (chord: number) => {
      const open = chords[chord].filter((key) => !marks.has(spot(chord, key)));
      for (const played of chord === at ? wrong : []) {
        if (!open.length) {
          extras.set(chord, [...(extras.get(chord) ?? []), played]);
          continue;
        }
        const [meant] = open.splice(open.indexOf(nearest(open, played)), 1);
        marks.set(spot(chord, meant), { right: false, played });
      }
      for (const key of open) marks.set(spot(chord, key), { right: false });
    };
    let at = this.start - 1;
    for (const { chord, key, kind, jumped } of steps.reverse()) {
      if (chord !== at) {
        if (!jumped) for (let i = Math.max(at, this.start); i < chord; i++) missed(i);
        // What was marked here before counts no more.
        for (const old of chords[chord]) marks.delete(spot(chord, old));
        extras.delete(chord);
        at = chord;
        wrong = [];
      }
      if (kind === 'right') marks.set(spot(chord, key), { right: true });
      if (kind === 'late') marks.set(spot(chord - 1, key), { right: true });
      if (kind === 'wrong') wrong.push(key);
    }
    if (at >= this.start && this.next?.chord !== at) missed(at);
    this.told = { last: this.best.last, marks, extras };
    return this.told;
  }
}
