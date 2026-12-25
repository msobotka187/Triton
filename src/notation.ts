/** Reads the bars of a sheet: what is in them, when, and how it is written. See score-edit.ts for changing it. */
import { attribute, find, make, numberIn, parse, remove, setAttribute, tags, textIn, type Tag } from './xml';

/** A sheet cut into its bars, so that a change copies only the bars it is in. */
export interface SheetText {
  /** What stands before each bar, and after the last one. */
  readonly gaps: readonly string[];
  readonly bars: readonly string[];
}

export interface Pitch {
  step: string;
  /** Sharps, or flats below 0. */
  alter: number;
  octave: number;
}

/** What applies at the start of a bar. */
export interface Context {
  /** How many units of time there are in a quarter note. */
  quarter: number;
  /** How many sharps, or flats below 0. */
  fifths: number;
  beats: number;
  unit: number;
  staves: number;
  /** For each staff, counted from 1, the place of its lowest line: C0 is 0, D0 is 1. */
  lines: Record<number, number>;
  /** For each staff, by how many octaves it sounds higher than it is written. */
  octaves: Record<number, number>;
}

/** Notes struck together, a rest, a gap that shows nothing, or notes that take no time. */
export interface Event {
  at: number;
  length: number;
  kind: 'notes' | 'rest' | 'gap' | 'grace';
  tags: Tag[];
}

/** Marks and signs between the notes. */
export interface Other {
  at: number;
  other: Tag | string;
}

/** Events that follow each other. A bar has one for each voice. */
export interface Lane {
  start: number;
  pieces: (Event | Other)[];
}

export interface Bar {
  root: Tag;
  lanes: Lane[];
  length: number;
}

export type NameStyle = 'under' | 'above' | 'inside' | 'row';
/** From the middle of a notehead to the middle of its name, in spaces between two lines of the staff. */
export type Offset = readonly [x: number, y: number];

/** A note or rest, as the page needs to know it. */
export interface Info {
  id: string;
  bar: number;
  at: number;
  length: number;
  staff: number;
  lane: number;
  pitch: Pitch | null;
  type: string;
  dots: number;
  grace: boolean;
  tuplet: boolean;
  tied: boolean;
  hidden: boolean;
  name: NameStyle | null;
  /** Its name is written small, such as c for C. */
  lower: boolean;
  /** Where the player moved its name to. */
  moved: Offset | null;
}

export const isEvent = (piece: Event | Other): piece is Event => 'kind' in piece;
export const eventsOf = ({ pieces }: Lane): Event[] => pieces.filter(isEvent);
export const endOf = (lane: Lane): number => eventsOf(lane).reduce((end, { at, length }) => Math.max(end, at + length), lane.start);

const STEPS = 'CDEFGAB';
const KEYS = [0, 2, 4, 5, 7, 9, 11];
/** The order in which a key signature gets its sharps. Flats come the other way round. */
const SHARPENED = 'FCGDAEB';

export const midiOf = ({ step, alter, octave }: Pitch) => (octave + 1) * 12 + KEYS[STEPS.indexOf(step)] + alter;
/** The place among the white keys: C0 is 0, D0 is 1. */
export const placeOf = ({ step, octave }: Pitch) => octave * 7 + STEPS.indexOf(step);

/** What the key signature does to a step. */
export function signOf(step: string, fifths: number): number {
  const order = SHARPENED.indexOf(step);
  if (fifths > 0) return order < fifths ? 1 : 0;
  return 6 - order < -fifths ? -1 : 0;
}

export const pitchAt = (place: number, fifths: number): Pitch => {
  const step = STEPS[((place % 7) + 7) % 7];
  return { step, alter: signOf(step, fifths), octave: Math.floor(place / 7) };
};

/** How to write a key of the piano: as in the scale if it is there, else with the kind of sign that is asked for. */
export function spell(midi: number, fifths: number, sharps: boolean): Pitch {
  const ways = [...STEPS].flatMap((step) =>
    [-1, 0, 1].flatMap((alter): Pitch[] => {
      const octave = (midi - alter - KEYS[STEPS.indexOf(step)]) / 12 - 1;
      return Number.isInteger(octave) ? [{ step, alter, octave }] : [];
    }),
  );
  return (
    ways.find(({ step, alter }) => alter === signOf(step, fifths)) ??
    ways.find(({ alter }) => alter === 0) ??
    ways.find(({ alter }) => alter === (sharps ? 1 : -1))!
  );
}

/** Units in a quarter note must divide by this, to have room for dotted 32nd notes and tied remains. */
const FINEST = 16;

/** Counts time finely enough for every length that can be chosen. */
function refine(xml: string): string {
  let times = 1;
  return xml.replace(
    /<divisions>\s*(\d+)\s*<\/divisions>|(<(duration|offset)\b[^>]*>)\s*(-?\d+)\s*(<\/\3>)/g,
    (whole, divisions, open, _name, value, close) => {
      if (open) return times === 1 ? whole : open + Number(value) * times + close;
      const now = Number(divisions);
      times = 1;
      while ((now * times) % FINEST) times++;
      return `<divisions>${now * times}</divisions>`;
    },
  );
}

const BAR = /<measure\b[^]*?<\/measure>/g;

export function split(xml: string): SheetText {
  const text = refine(xml);
  const gaps: string[] = [];
  const bars: string[] = [];
  let at = 0;
  for (const { 0: bar, index } of text.matchAll(BAR)) {
    gaps.push(text.slice(at, index));
    bars.push(bar);
    at = index + bar.length;
  }
  gaps.push(text.slice(at));
  return { gaps, bars };
}

/** Every note and rest has its id, by which it is found in the drawing. */
export const noteId = (bar: number, note: number) => `n${bar}-${note}`;

/** The whole sheet, with the ids of its notes. */
export function join({ gaps, bars }: SheetText): string {
  return bars.map((text, bar) => gaps[bar] + identify(text, bar)).join('') + gaps[bars.length];
}

function identify(text: string, bar: number): string {
  let note = 0;
  return text.replace(/<note(?=[\s>])([^>]*)>/g, (_, attributes: string) => {
    const others = attributes.replace(/\s+(?:xml:)?id="[^"]*"/g, '');
    return `<note id="${noteId(bar, note++)}"${others}>`;
  });
}

/** The notes and rests of a bar in the order they are written, which their ids count. */
export const notesOf = (root: Tag) => tags(root, 'note');

function clefLine(clef: Tag): number {
  const line = numberIn(clef, 'line', 2);
  const sign = textIn(clef, 'sign');
  const reference = sign === 'F' ? 24 : sign === 'C' ? 28 : 32;
  return reference - 2 * (line - 1) + 7 * numberIn(clef, 'clef-octave-change');
}

/** What a tag changes for the notes after it. */
function pass(tag: Tag, now: Context): Context {
  if (tag.name === 'attributes') {
    const key = find(tag, 'key');
    const time = find(tag, 'time');
    const lines = { ...now.lines };
    for (const clef of tags(tag, 'clef')) lines[Number(attribute(clef, 'number') ?? 1)] = clefLine(clef);
    return {
      ...now,
      quarter: numberIn(tag, 'divisions', now.quarter),
      fifths: key ? numberIn(key, 'fifths', now.fifths) : now.fifths,
      beats: time && find(time, 'beats') ? textIn(time, 'beats').split('+').reduce((sum, n) => sum + Number(n), 0) : now.beats,
      unit: time ? numberIn(time, 'beat-type', now.unit) : now.unit,
      staves: numberIn(tag, 'staves', now.staves),
      lines,
    };
  }
  if (tag.name !== 'direction') return now;
  const staff = numberIn(tag, 'staff', 1);
  const shift = tags(tag, 'direction-type').flatMap((type) => tags(type, 'octave-shift'))[0];
  if (!shift) return now;
  const type = attribute(shift, 'type');
  const far = (Number(attribute(shift, 'size') ?? 8) - 1) / 7;
  // "down" writes the notes lower than they sound.
  const octaves = type === 'down' ? far : type === 'up' ? -far : type === 'stop' ? 0 : now.octaves[staff];
  return { ...now, octaves: { ...now.octaves, [staff]: octaves } };
}

const START: Context = { quarter: FINEST, fifths: 0, beats: 4, unit: 4, staves: 1, lines: { 1: 30 }, octaves: {} };

/** What applies at the start of every bar. */
export function contextsOf({ gaps, bars }: SheetText): Context[] {
  let now = START;
  return bars.map((text, i) => {
    if (/<part\s/.test(gaps[i])) now = START;
    let start = now;
    if (/<attributes|<octave-shift/.test(text)) {
      const root = parse(text);
      // Signs before the first note apply from the start of the bar.
      let begun = false;
      for (const tag of tags(root)) {
        begun ||= tag.name === 'note' || tag.name === 'forward';
        now = pass(tag, now);
        if (!begun) start = now;
      }
    }
    return start;
  });
}

/** What applies at some time within a bar. */
export function contextAt(bar: Bar, start: Context, at: number): Context {
  const marks = bar.lanes.flatMap(({ pieces }) => pieces.flatMap((piece) => (isEvent(piece) || typeof piece.other === 'string' ? [] : [{ at: piece.at, tag: piece.other }])));
  return marks
    .filter((mark) => mark.at <= at)
    .sort((a, b) => a.at - b.at)
    .reduce((now, { tag }) => pass(tag, now), start);
}

export const fullBar = ({ quarter, beats, unit }: Context) => (quarter * 4 * beats) / unit;

const lengthOf = (tag: Tag) => numberIn(tag, 'duration');

export function readBar(text: string, context: Context): Bar {
  const root = parse(text);
  const lanes: Lane[] = [{ start: 0, pieces: [] }];
  let at = 0;
  for (const child of root.children) {
    const lane = lanes[lanes.length - 1];
    if (typeof child === 'string') {
      if (child.trim()) lane.pieces.push({ at, other: child });
      continue;
    }
    if (child.name === 'backup') {
      at = Math.max(0, at - lengthOf(child));
      lanes.push({ start: at, pieces: [] });
    } else if (child.name === 'forward') {
      lane.pieces.push({ at, length: lengthOf(child), kind: 'gap', tags: [child] });
      at += lengthOf(child);
    } else if (child.name === 'note') {
      const last = lane.pieces.at(-1);
      if (find(child, 'chord') && last && isEvent(last)) {
        last.tags.push(child);
        continue;
      }
      const kind = find(child, 'grace') ? 'grace' : find(child, 'rest') ? 'rest' : 'notes';
      const length = kind === 'grace' ? 0 : lengthOf(child);
      lane.pieces.push({ at, length, kind, tags: [child] });
      at += length;
    } else lane.pieces.push({ at, other: child });
  }
  return { root, lanes, length: Math.max(...lanes.map(endOf)) || fullBar(context) };
}

/** Puts the lanes back into the bar. */
export function writeLanes({ root, lanes }: Bar) {
  root.children = lanes.flatMap((lane, i) => {
    const back = i ? endOf(lanes[i - 1]) - lane.start : 0;
    const inside = lane.pieces.flatMap((piece) => (isEvent(piece) ? piece.tags : [piece.other]));
    return back > 0 ? [make('backup', make('duration', String(back))), ...inside] : inside;
  });
}

export const staffOf = (tag: Tag) => numberIn(tag, 'staff', 1);
export const pitchOf = (tag: Tag): Pitch | null => {
  const pitch = find(tag, 'pitch');
  return pitch ? { step: textIn(pitch, 'step'), alter: numberIn(pitch, 'alter'), octave: numberIn(pitch, 'octave') } : null;
};
export const isTuplet = ({ tags: [first] }: Event) => Boolean(first && find(first, 'time-modification'));
export const hasTie = (tag: Tag, type: 'start' | 'stop') => tags(tag, 'tie').some((tie) => attribute(tie, 'type') === type);

/** The lanes that belong to a staff, the main voice first. */
export function lanesOf(bar: Bar, staff: number): Lane[] {
  const voice = (lane: Lane) => Math.min(...eventsOf(lane).flatMap(({ tags }) => tags.map((tag) => numberIn(tag, 'voice', 99))));
  const own = (lane: Lane) => {
    const notes = eventsOf(lane).flatMap((event) => (event.kind === 'gap' ? [] : event.tags.slice(0, 1)));
    return notes.length > 0 && notes.filter((note) => staffOf(note) === staff).length * 2 >= notes.length;
  };
  return bar.lanes.filter(own).sort((a, b) => voice(a) - voice(b));
}

export function infosOf(text: string, bar: number, context: Context): Info[] {
  const { root, lanes } = readBar(text, context);
  const ids = new Map(notesOf(root).map((tag, i) => [tag, noteId(bar, i)]));
  return lanes.flatMap((lane, i) =>
    eventsOf(lane).flatMap((event) =>
      event.kind === 'gap'
        ? []
        : event.tags.map((tag): Info => ({
            id: ids.get(tag)!,
            bar,
            at: event.at,
            length: event.length,
            staff: staffOf(tag),
            lane: i,
            pitch: pitchOf(tag),
            type: textIn(event.tags[0], 'type'),
            dots: tags(event.tags[0], 'dot').length,
            grace: event.kind === 'grace',
            tuplet: isTuplet(event),
            tied: hasTie(tag, 'stop'),
            hidden: attribute(tag, 'print-object') === 'no',
            ...nameIn(tag),
          })),
    ),
  );
}

/** The order that the parts of a note must have. */
const ORDER =
  'grace cue chord pitch unpitched rest duration tie instrument footnote level voice type dot accidental time-modification stem notehead notehead-text staff beam notations lyric play listen'.split(' ');

/** Puts a part into a note where it belongs. */
export function insert(note: Tag, part: Tag) {
  const rank = ORDER.indexOf(part.name);
  const before = note.children.findIndex((child) => typeof child !== 'string' && ORDER.indexOf(child.name) > rank);
  if (before < 0) note.children.push(part);
  else note.children.splice(before, 0, part);
}

export function setPitch(note: Tag, { step, alter, octave }: Pitch) {
  remove(note, 'pitch');
  insert(note, make('pitch', make('step', step), ...(alter ? [make('alter', String(alter))] : []), make('octave', String(octave))));
}

/** How the name of a note is written, if it is. */
export function nameIn(note: Tag): Pick<Info, 'name' | 'lower' | 'moved'> {
  const moved = attribute(note, 'data-name-at')?.split(' ').map(Number);
  return {
    name: (attribute(note, 'data-name') as NameStyle | undefined) ?? null,
    lower: attribute(note, 'data-name-case') === 'lower',
    moved: moved?.length === 2 && moved.every(Number.isFinite) ? [moved[0], moved[1]] : null,
  };
}

/** A name in another style is back in its usual place. */
export function setName(note: Tag, name: NameStyle | null) {
  setAttribute(note, 'data-name', name);
  moveName(note, null);
  if (!name) setNameCase(note, false);
}

export const setNameCase = (note: Tag, lower: boolean) => setAttribute(note, 'data-name-case', lower ? 'lower' : null);
export const moveName = (note: Tag, to: Offset | null) =>
  setAttribute(note, 'data-name-at', to && to.map((far) => Math.round(far * 100) / 100).join(' '));

// Lengths

export const TYPES = ['whole', 'half', 'quarter', 'eighth', '16th', '32nd', '64th'] as const;
export type Type = (typeof TYPES)[number];

/** A length that one note can have. */
export interface Value {
  type: Type;
  dots: number;
}

export const lengthOfValue = ({ type, dots }: Value, quarter: number) =>
  ((quarter * 4) / 2 ** TYPES.indexOf(type)) * (2 - 1 / 2 ** dots);

/** The one note that is this long, if there is one. */
export function valueOf(length: number, quarter: number): Value | null {
  for (const type of TYPES) for (const dots of [0, 1, 2]) if (lengthOfValue({ type, dots }, quarter) === length) return { type, dots };
  return null;
}

/** Several notes or rests that are this long together, so that the beats stay easy to see. */
export function valuesFor(length: number, at: number, quarter: number): Value[] {
  const found: Value[] = [];
  let left = length;
  let now = at;
  while (left > 0) {
    const type = TYPES.find((one) => {
      const long = lengthOfValue({ type: one, dots: 0 }, quarter);
      return Number.isInteger(long) && long <= left && now % long === 0;
    });
    // Remains of a triplet, for one.
    if (!type) return [];
    const long = lengthOfValue({ type, dots: 0 }, quarter);
    found.push({ type, dots: 0 });
    left -= long;
    now += long;
  }
  return found;
}
