/** Writes a whole sheet in another scale. */
import { midiOf, type Pitch } from './notation';
import { keyById, KEYS, type Key, type Mode } from './theory';

/** The steps in fifths, as key signatures get their sharps. */
const FIFTHS = 'FCGDAEB';
const SIGNS: Record<number, string> = { [-2]: 'flat-flat', [-1]: 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp' };
/** The keys of a piano. */
const PIANO = [21, 108] as const;
/** Going round all twelve fifths leads to the same key of the piano, written another way. */
const ROUND = 12;

const NOTE = /<note(?=[\s>])[^>]*>[^]*?<\/note>/.source;
const PITCH = /<pitch>\s*<step>\s*([A-G])\s*<\/step>\s*(?:<alter>\s*([-+\d.]+)\s*<\/alter>\s*)?<octave>\s*(\d+)\s*<\/octave>\s*<\/pitch>/;
const KEY = /<key(?=[\s>])[^>]*>[^]*?<\/key>/.source;
const FIFTHS_TAG = /(<fifths>\s*)([-+]?\d+)(\s*<\/fifths>)/;

const pitchIn = (note: string): Pitch | null => {
  const [, step, alter, octave] = PITCH.exec(note) ?? [];
  return step ? { step, alter: Number(alter ?? 0), octave: Number(octave) } : null;
};

/** Every note that has a pitch, with the key signature at its place. */
function* notesIn(xml: string, fifths = 0): Generator<{ midi: number; fifths: number; length: number }> {
  for (const [text] of xml.matchAll(new RegExp(`<part\\s|${KEY}|${NOTE}`, 'g'))) {
    if (text.startsWith('<part')) fifths = 0;
    else if (text.startsWith('<key')) fifths = Number(FIFTHS_TAG.exec(text)?.[2] ?? fifths);
    else {
      const pitch = pitchIn(text);
      if (pitch) yield { midi: midiOf(pitch), fifths, length: Number(/<duration>\s*([\d.]+)/.exec(text)?.[1] ?? 0) };
    }
  }
}

/** How much each step of a scale is heard in music of that mode, by semitones above the tonic (Krumhansl and Kessler). */
const HEARD: Record<Mode, readonly number[]> = {
  major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
};
/** How much it counts that the last bass note is mostly the tonic, and that bars often have it lowest. */
const LAST = 0.25;
const LOWEST = 0.25;

function likeness(a: readonly number[], b: readonly number[]): number {
  const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const [ma, mb] = [mean(a), mean(b)];
  const sum = (of: (i: number) => number) => a.reduce((total, _, i) => total + of(i), 0);
  return sum((i) => (a[i] - ma) * (b[i] - mb)) / (Math.sqrt(sum((i) => (a[i] - ma) ** 2) * sum((i) => (b[i] - mb) ** 2)) || 1);
}

/** Major or minor, which most files do not say: told by which notes there are, and where it ends. */
function modeOf(xml: string): Mode {
  if (/<mode>\s*minor\s*<\/mode>/.test(xml)) return 'minor';
  // By semitones above the tonic that the signature has in major. The one in minor is 9 above it.
  const heard = Array<number>(12).fill(0);
  const lowest: number[] = [];
  let fifths = 0;
  for (const [bar] of xml.matchAll(/<part\s|<measure\s[^]*?<\/measure>/g)) {
    if (bar.startsWith('<part')) fifths = 0;
    const notes = [...notesIn(bar, fifths)];
    fifths = Number([...bar.matchAll(new RegExp(FIFTHS_TAG, 'g'))].at(-1)?.[2] ?? fifths);
    if (!notes.length) continue;
    for (const { midi, fifths, length } of notes) heard[above(midi, fifths)] += length;
    const low = notes.reduce((low, note) => (note.midi < low.midi ? note : low));
    lowest.push(above(low.midi, low.fifths));
  }
  const bars = (tonic: number) => lowest.filter((one) => one === tonic).length;
  const bass = (LOWEST * (bars(0) - bars(9))) / (bars(0) + bars(9) || 1);
  const major = likeness(heard, HEARD.major) + (lowest.at(-1) === 0 ? LAST : 0) + bass;
  const minor = likeness(heard.map((_, i) => heard[(i + 9) % 12]), HEARD.minor) + (lowest.at(-1) === 9 ? LAST : 0);
  return minor > major ? 'minor' : 'major';
}

const above = (midi: number, fifths: number) => (((midi - 7 * fifths) % 12) + 12) % 12;

/** The scale a sheet begins in. */
export function keyOfSheet(xml: string): Key {
  const signature = Math.max(-7, Math.min(7, Number(FIFTHS_TAG.exec(xml)?.[2] ?? 0)));
  const mode = modeOf(xml);
  return KEYS.find((key) => key.mode === mode && key.signature === signature)!;
}

/** How many semitones to go: the shorter way, unless that leaves the piano. */
function wayTo(xml: string, fifths: number): number {
  const up = (((fifths * 7) % 12) + 12) % 12;
  if (!up) return 0;
  const ways = up <= 6 ? [up, up - 12] : [up - 12, up];
  const keys = [...notesIn(xml)].map(({ midi }) => midi);
  const beyond = (way: number) => keys.filter((midi) => midi + way < PIANO[0] || midi + way > PIANO[1]).length;
  return beyond(ways[1]) < beyond(ways[0]) ? ways[1] : ways[0];
}

/** Moves the name of a note by fifths. One with more signs than `most` is written another way. */
function move(step: string, alter: number, fifths: number, most: number) {
  let place = FIFTHS.indexOf(step) + 7 * alter + fifths;
  let respelled = false;
  while (Math.abs(Math.floor(place / 7)) > most) {
    place -= Math.sign(place) * ROUND;
    respelled = true;
  }
  return { step: FIFTHS[((place % 7) + 7) % 7], alter: Math.floor(place / 7), respelled };
}

/** The sheet in another scale of the same mode. Changes of key within it move along. */
export function transpose(xml: string, from: Key, to: Key): string {
  const fifths = to.signature - from.signature;
  if (!fifths) return xml;
  const way = wayTo(xml, fifths);
  /** At the current place, where another way of writing can spare a signature with more than seven signs. */
  let here = fifths;
  /** Places on the staff where a note of this bar was written another way, so that signs may no longer hold. */
  const odd = new Set<string>();

  const moveKey = (key: string) =>
    key.replace(/<cancel\b[^>]*>[^<]*<\/cancel>\s*/, '').replace(FIFTHS_TAG, (_, open: string, text: string, close: string) => {
      const next = Number(text) + fifths;
      here = Math.abs(next) > 7 ? fifths - Math.sign(next) * ROUND : fifths;
      return open + (Number(text) + here) + close;
    });

  const moveNote = (note: string) => {
    const pitch = pitchIn(note);
    // Quarter tones are not on a piano.
    if (!pitch || !Number.isInteger(pitch.alter)) return note;
    const { step, alter, respelled } = move(pitch.step, pitch.alter, here, 2);
    const octave = (midiOf(pitch) + way - midiOf({ step, alter, octave: 0 })) / 12;
    const moved = note
      .replace(PITCH, `<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${octave}</octave></pitch>`)
      .replace(/(<accidental\b[^>]*>)[^<]*/, `$1${SIGNS[alter]}`);
    const place = `${/<staff>(\d+)/.exec(note)?.[1] ?? 1}:${step}${octave}`;
    if (respelled) odd.add(place);
    if (!odd.has(place) || moved.includes('<accidental')) return moved;
    return insertSign(moved, SIGNS[alter]);
  };

  const moveChordName = (harmony: string) =>
    harmony
      .replace(/<frame\b[^>]*>[^]*?<\/frame>/g, '') // how to grip it on a guitar
      .replace(
        /<(root|bass)-step\b[^>]*>\s*([A-G])\s*<\/\1-step>(\s*<\1-alter\b[^>]*>\s*([-+]?\d+)\s*<\/\1-alter>)?/g,
        (_, name: string, letter: string, _sign, sign = '0') => {
          const { step, alter } = move(letter, Number(sign), here, 1);
          return `<${name}-step>${step}</${name}-step>${alter ? `<${name}-alter>${alter}</${name}-alter>` : ''}`;
        },
      );

  return xml.replace(new RegExp(`<part\\s|<measure\\s|${KEY}|${NOTE}|<harmony\\b[^>]*>[^]*?</harmony>`, 'g'), (text) => {
    if (text.startsWith('<note')) return moveNote(text);
    if (text.startsWith('<key')) return moveKey(text);
    if (text.startsWith('<harmony')) return moveChordName(text);
    odd.clear();
    if (text.startsWith('<part')) here = fifths;
    return text;
  });
}

/** Where MusicXML wants it: after the length, before what follows here. */
const insertSign = (note: string, sign: string) =>
  note.replace(
    /(?=<(?:time-modification|stem|notehead|notehead-text|staff|beam|notations|lyric|play|listen)\b|<\/note>)/,
    `<accidental>${sign}</accidental>`,
  );

/** A sheet as the player wants it: in the scale they chose, if it has the mode of the sheet. */
export function inScale(xml: string, chosen?: string): { xml: string; key: Key; written: Key } {
  const written = keyOfSheet(xml);
  const wanted = chosen ? keyById(chosen) : written;
  const key = wanted.mode === written.mode ? wanted : written;
  return { xml: transpose(xml, written, key), key, written };
}
