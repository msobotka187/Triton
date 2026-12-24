import { noteName, type Language } from './i18n';
import { pitchOf, placeOf, spell, type NameStyle, type Pitch } from './notation';
import { isSung, ROOM } from './room';
import { parse } from './xml';
import type { Drawn, DrawnNote } from './drawn';

/** A name to write at a note. */
export interface Name {
  pitch: Pitch;
  style: NameStyle;
}

const SIGNS: Record<number, string> = { [-2]: 'bb', [-1]: 'b', 1: '#', 2: '##' };

export const nameOf = ({ step, alter }: Pitch, language: Language) => noteName(step + (SIGNS[alter] ?? ''), language);

/** A key of the piano as the scale spells it, with its octave, e.g. F♯4 or G♭4. `fifths` counts the sharps, or flats below 0. */
export function keyNameOf(midi: number, fifths: number, language: Language): string {
  const pitch = spell(midi, fifths, fifths >= 0);
  return nameOf(pitch, language) + pitch.octave;
}

/** What was played instead of another note, e.g. F♯. The octave is there only when it is not the nearest one. */
export function insteadName(midi: number, asked: number, fifths: number, language: Language): string {
  const pitch = spell(midi, fifths, fifths >= 0);
  return nameOf(pitch, language) + (Math.abs(midi - asked) > 6 ? pitch.octave : '');
}

/** The names that are written into a sheet, by the ids of its notes. */
export function namesIn(xml: string): Map<string, Name> {
  const names = new Map<string, Name>();
  for (const [note, id, style] of xml.matchAll(/<note id="([^"]+)"[^>]*\sdata-name="(\w+)"[^]*?<\/note>/g)) {
    const pitch = pitchOf(parse(note));
    if (pitch) names.set(id, { pitch, style: style as NameStyle });
  }
  return names;
}

/** Where the lowest line of a staff is, in steps of the scale, for each kind of clef. */
const CLEFS: Record<string, number> = { G: 32, F: 24, C: 28 };

/**
 * How far below the lowest line of its staff a note or chord ends, in spaces
 * between two lines. Negative above that line.
 */
function endOfChord(notes: readonly string[], lowestLine: number): number {
  const places = notes.flatMap((note) => {
    const pitch = pitchOf(parse(note));
    return pitch ? [placeOf(pitch)] : [];
  });
  const stem = notes[0].includes('<stem>down') ? 3.5 : 0.5;
  return (lowestLine - Math.min(...places)) / 2 + stem;
}

/**
 * The sheet with room below its staves for the names, to draw it from. The
 * engraver keeps room for words that are sung, so there are some that are not shown.
 */
export function withRoom(xml: string, language: Language): string {
  const names = namesIn(xml);
  if (![...names.values()].some(({ style }) => style !== 'inside')) return xml;
  const verse = isSung(xml) ? Math.max(1, ...[...xml.matchAll(/<lyric\s[^>]*number="(\d+)"/g)].map(([, number]) => Number(number))) : 0;
  // Notes under such a line are written lower than they sound.
  const shifted = xml.includes('<octave-shift');
  const clefs = new Map<string, number>();
  const chords = new Map<string, { notes: string[]; lowestLine: number }>();
  let chord: string[] = [];
  for (const [tag, clefStaff, clef, id] of xml.matchAll(/<clef\b(?:[^>]*\snumber="(\d+)")?[^>]*>([^]*?)<\/clef>|<note id="([^"]+)"[^]*?<\/note>/g)) {
    if (!id) {
      const read = (name: string) => new RegExp(`<${name}>([^<]+)<`).exec(clef)?.[1];
      const line = Number(read('line') ?? 2);
      clefs.set(clefStaff ?? '1', (CLEFS[read('sign') ?? ''] ?? 30) - 2 * (line - 1) + 7 * Number(read('clef-octave-change') ?? 0));
    } else if (/<chord\s*\/?>/.test(tag) && chord.length) chord.push(tag);
    else {
      chord = [tag];
      const staff = /<staff>(\d+)</.exec(tag)?.[1] ?? '1';
      chords.set(id, { notes: chord, lowestLine: clefs.get(staff) ?? 30 });
    }
  }
  return xml.replace(/<note id="([^"]+)"[^]*?<\/note>/g, (note, id) => {
    const { notes, lowestLine } = chords.get(id) ?? { notes: [], lowestLine: 0 };
    const written = notes.flatMap((tag) => names.get(/ id="([^"]+)"/.exec(tag)![1]) ?? []).filter(({ style }) => style !== 'inside');
    if (!written.length || /<grace\b/.test(note)) return note;
    const words = written.map(({ pitch }) => nameOf(pitch, language)).sort((a, b) => b.length - a.length);
    // Names under a note may begin inside the staff.
    const inside = written[0].style === 'under' && !shifted ? Math.max(0, -endOfChord(notes, lowestLine)) : 0;
    const height = words.length * LINE - inside;
    // A line of words is higher than one of names, and there is some room around them.
    const lines = Math.max(1, Math.ceil((height - 1.2) / 2.2));
    const lyrics = Array.from(
      { length: lines },
      (_, i) => `<lyric number="${verse + i + 1}" color="${ROOM}"><text>${i ? '.' : words[0]}</text></lyric>`,
    );
    return note.replace('</note>', `${lyrics.join('')}</note>`);
  });
}

/** Sizes, in spaces between two lines of a staff. */
const SIZE = 2;
/** From one name to the next below it, as in style.css. */
export const LINE = 1.85;
const SHIFT = 0.25;
const INSIDE = [1.25, 0.92, 0.7, 0.55];

/** Writes names at the notes of a drawn sheet, into a layer over it. */
export function writeNames(layer: HTMLElement, drawn: Drawn, names: ReadonlyMap<string, Name>, language: Language, chosen?: ReadonlySet<string>) {
  const { gap, bars, notes } = drawn;
  const host = layer.parentElement!.getBoundingClientRect();
  const labels: HTMLElement[] = [];
  const write = (text: string[], x: number, y: number, size: number, kind: string, on: boolean) => {
    const label = document.createElement('span');
    label.className = `note-name is-${kind}${on ? ' is-chosen' : ''}`;
    label.append(...text.flatMap((line, i) => (i ? [document.createElement('br'), line] : [line])));
    label.style.cssText = `left:${x}px;top:${y}px;font-size:${size}px`;
    labels.push(label);
  };

  /** Names below a chord stand together, by the chord or note they belong to. */
  const stacks = new Map<Element, DrawnNote[]>();
  /** Below each staff of each line, clear of its notes. */
  const rows = new Map<string, number>();
  const measures = new Map(bars.map((bar) => [bar.element, bar]));
  for (const room of layer.parentElement!.querySelectorAll(`g.verse[color="${ROOM}"]`)) {
    const bar = measures.get(room.closest('g.measure')!)!;
    const key = `${bar.line}:${[...bar.element.querySelectorAll('g.staff')].indexOf(room.closest('g.staff')!)}`;
    rows.set(key, Math.min(rows.get(key) ?? Infinity, room.getBoundingClientRect().top - host.top + gap * SHIFT));
  }
  for (const [id, { pitch, style }] of names) {
    const note = notes.get(id);
    if (!note) continue;
    if (style === 'inside') {
      const text = nameOf(pitch, language);
      const { left, right, top, bottom } = note.box;
      const hollow = note.element.querySelector('g.notehead use')?.getAttribute('xlink:href')?.includes('E0A4') === false;
      write([text], (left + right) / 2, (top + bottom) / 2, gap * (INSIDE[text.length - 1] ?? 0.5), hollow ? 'inside is-hollow' : 'inside', false);
      continue;
    }
    const anchor = note.element.closest('g.chord') ?? note.element;
    const stack = stacks.get(anchor);
    if (stack) stack.push(note);
    else stacks.set(anchor, [note]);
  }
  for (const [anchor, stack] of stacks) {
    stack.sort((a, b) => a.box.top - b.box.top);
    const [{ box, bar, staff }] = stack;
    const lines = stack.map(({ id }) => nameOf(names.get(id)!.pitch, language));
    const on = stack.some(({ id }) => chosen?.has(id));
    const x = (box.left + box.right) / 2;
    if (names.get(stack[0].id)!.style === 'under') {
      // Clear of the stem, and of a dot or an accent below the note.
      const stems = [...anchor.querySelectorAll('g.stem, g.artic')].map((stem) => stem.getBoundingClientRect().bottom - host.top);
      write(lines, x, Math.max(...stems, stack[stack.length - 1].box.bottom) + gap * 0.35, gap * SIZE, 'under', on);
      continue;
    }
    const key = `${bars[bar].line}:${staff}`;
    if (!rows.has(key)) rows.set(key, rowBelow(drawn, bars[bar].line, staff));
    write(lines, x, rows.get(key)!, gap * SIZE, 'row', on);
  }
  layer.replaceChildren(...labels);
}

function rowBelow({ gap, bars, notes }: Drawn, line: number, staff: number): number {
  const same = bars.find((bar) => bar.line === line)!;
  const { bottom } = same.staves[staff];
  const next = same.staves[staff + 1]?.top ?? Infinity;
  const lowest = [...notes.values()].filter((note) => note.staff === staff && bars[note.bar].line === line).map(({ box }) => box.bottom);
  // Not down into the next staff, however low the notes go.
  return Math.min(Math.max(bottom + gap * 1.6, ...lowest.map((low) => low + gap * 0.5)), next - gap * SIZE * 1.6);
}
