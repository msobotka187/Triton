import { noteName, type Language } from './i18n';
import { nameIn, pitchOf, placeOf, spell, type NameStyle, type Offset, type Pitch } from './notation';
import { isSung, ROOM } from './room';
import { parse } from './xml';
import type { Drawn, DrawnNote } from './drawn';

/** A name to write at a note. */
export interface Name {
  pitch: Pitch;
  style: NameStyle;
  /** In small letters. */
  lower: boolean;
  /** Where the player moved it to. */
  moved: Offset | null;
}

const SIGNS: Record<number, string> = { [-2]: 'bb', [-1]: 'b', 1: '#', 2: '##' };

export const nameOf = ({ step, alter }: Pitch, language: Language) => noteName(step + (SIGNS[alter] ?? ''), language);

/** As it is written on the sheet. */
export const textOf = ({ pitch, lower }: Pick<Name, 'pitch' | 'lower'>, language: Language) =>
  lower ? nameOf(pitch, language).toLowerCase() : nameOf(pitch, language);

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
  for (const [text, id] of xml.matchAll(/<note id="([^"]+)"[^>]*\sdata-name="\w+"[^]*?<\/note>/g)) {
    const note = parse(text);
    const pitch = pitchOf(note);
    const { name, lower, moved } = nameIn(note);
    if (pitch && name) names.set(id, { pitch, style: name, lower, moved });
  }
  return names;
}

/** Where the lowest line of a staff is, in steps of the scale, for each kind of clef. */
const CLEFS: Record<string, number> = { G: 32, F: 24, C: 28 };

/**
 * How far below the lowest line of its staff a note or chord ends, or above the
 * highest one, in spaces between two lines. Negative where it ends before that line.
 */
function endOfChord(notes: readonly string[], lowestLine: number, above: boolean): number {
  const places = notes.flatMap((note) => {
    const pitch = pitchOf(parse(note));
    return pitch ? [placeOf(pitch)] : [];
  });
  const down = notes[0].includes('<stem>down');
  // A stem that is not told may go up.
  if (above) return (Math.max(...places) - lowestLine - 8) / 2 + (down ? 0.5 : 3.5);
  return (lowestLine - Math.min(...places)) / 2 + (down ? 3.5 : 0.5);
}

/**
 * The sheet with room below and above its staves for the names, to draw it from. The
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
    const roomFor = (some: readonly Name[], above: boolean) => {
      if (!some.length) return '';
      // One that was moved keeps its room, or the notes would move as well.
      const words = some.map(({ pitch }) => nameOf(pitch, language)).sort((a, b) => b.length - a.length);
      // Names at a note may begin inside the staff.
      const inside = some[0].style !== 'row' && !shifted ? Math.max(0, -endOfChord(notes, lowestLine, above)) : 0;
      const height = words.length * LINE - inside;
      // A line of words is higher than one of names, and there is some room around them.
      const lines = Math.max(1, Math.ceil((height - 1.2) / 2.2));
      return Array.from(
        { length: lines },
        (_, i) => `<lyric number="${verse + i + 1}"${above ? ' placement="above"' : ''} color="${ROOM}"><text>${i ? '.' : words[0]}</text></lyric>`,
      ).join('');
    };
    const below = roomFor(written.filter(({ style }) => style !== 'above'), false);
    return note.replace('</note>', `${below}${roomFor(written.filter(({ style }) => style === 'above'), true)}</note>`);
  });
}

/** Sizes, in spaces between two lines of a staff. */
export const SIZE = 2;
/** From one name to the next below it, as in style.css. */
export const LINE = 1.85;
const SHIFT = 0.25;
const INSIDE = [1.25, 0.92, 0.7, 0.55];

/** Writes names at the notes of a drawn sheet, into a layer over it. */
export function writeNames(layer: HTMLElement, drawn: Drawn, names: ReadonlyMap<string, Name>, language: Language, chosen?: ReadonlySet<string>) {
  const { gap, bars, notes } = drawn;
  const host = layer.parentElement!.getBoundingClientRect();
  const labels: HTMLElement[] = [];
  const write = (id: string, x: number, y: number, size: number, kind: string) => {
    const label = document.createElement('span');
    label.className = `note-name is-${kind}${chosen?.has(id) ? ' is-chosen' : ''}`;
    label.dataset.note = id;
    label.textContent = textOf(names.get(id)!, language);
    label.style.cssText = `left:${x}px;top:${y}px;font-size:${size}px`;
    labels.push(label);
  };

  /** Names below or above a chord stand together, by the chord or note they belong to. */
  const stacks = { under: new Map<Element, DrawnNote[]>(), above: new Map<Element, DrawnNote[]>(), row: new Map<Element, DrawnNote[]>() };
  /** Below each staff of each line, clear of its notes. */
  const rows = new Map<string, number>();
  const measures = new Map(bars.map((bar) => [bar.element, bar]));
  for (const room of layer.parentElement!.querySelectorAll(`g.verse[color="${ROOM}"]`)) {
    const bar = measures.get(room.closest('g.measure')!)!;
    const staff = [...bar.element.querySelectorAll('g.staff')].indexOf(room.closest('g.staff')!);
    const top = room.getBoundingClientRect().top - host.top;
    // Room above the staff is for names above the notes.
    if (top < bar.staves[staff].top) continue;
    const key = `${bar.line}:${staff}`;
    rows.set(key, Math.min(rows.get(key) ?? Infinity, top + gap * SHIFT));
  }
  for (const [id, name] of names) {
    const note = notes.get(id);
    if (!note) continue;
    const { left, right, top, bottom } = note.box;
    if (name.moved) {
      const [x, y] = name.moved;
      write(id, (left + right) / 2 + x * gap, (top + bottom) / 2 + y * gap, gap * SIZE, 'moved');
      continue;
    }
    if (name.style === 'inside') {
      const text = textOf(name, language);
      const hollow = note.element.querySelector('g.notehead use')?.getAttribute('xlink:href')?.includes('E0A4') === false;
      write(id, (left + right) / 2, (top + bottom) / 2, gap * (INSIDE[text.length - 1] ?? 0.5), hollow ? 'inside is-hollow' : 'inside');
      continue;
    }
    const anchor = note.element.closest('g.chord') ?? note.element;
    const stack = stacks[name.style].get(anchor);
    if (stack) stack.push(note);
    else stacks[name.style].set(anchor, [note]);
  }
  const writeStack = (stack: DrawnNote[], y: number, kind: NameStyle) => {
    stack.sort((a, b) => a.box.top - b.box.top);
    const { left, right } = stack[0].box;
    stack.forEach(({ id }, i) => write(id, (left + right) / 2, y + i * LINE * gap, gap * SIZE, kind));
  };
  /** Clear of the stem, and of a dot or an accent at the note. */
  const around = (anchor: Element) =>
    [...anchor.querySelectorAll('g.notehead, g.stem, g.artic')].map((part) => part.getBoundingClientRect()).filter(({ height }) => height);
  for (const [anchor, stack] of stacks.under) {
    writeStack(stack, Math.max(...around(anchor).map(({ bottom }) => bottom)) - host.top + gap * 0.35, 'under');
  }
  /** Fingerings, chord symbols and other words of a bar, which the names above its notes go over. */
  const words = new Map<number, DOMRect[]>();
  for (const [anchor, stack] of stacks.above) {
    const { bar, staff, box } = stack[0];
    if (!words.has(bar)) {
      words.set(bar, [...bars[bar].element.querySelectorAll('g.fing, g.harm, g.dir, g.tempo, g.tupletNum')].map((word) => word.getBoundingClientRect()));
    }
    const wide = Math.max(...stack.map(({ id }) => textOf(names.get(id)!, language).length)) * gap * SIZE * 0.6;
    const middle = host.left + (box.left + box.right) / 2;
    const height = stack.length * LINE * gap;
    // Not up into the staff above.
    const highest = staff ? host.top + bars[bar].staves[staff - 1].bottom + height : -Infinity;
    let bottom = Math.min(...around(anchor).map(({ top }) => top)) - gap * 0.35;
    const beside = words.get(bar)!.filter(({ left, right, width }) => width && left < middle + wide / 2 && right > middle - wide / 2);
    // From the lowest up, as over one there may be the next.
    for (const word of beside.sort((a, b) => b.bottom - a.bottom)) {
      const over = word.top - gap * 0.2;
      if (word.top < bottom && word.bottom > bottom - height && over >= highest) bottom = over;
    }
    writeStack(stack, bottom - height - host.top, 'above');
  }
  for (const stack of stacks.row.values()) {
    const [{ bar, staff }] = stack;
    const key = `${bars[bar].line}:${staff}`;
    if (!rows.has(key)) rows.set(key, rowBelow(drawn, bars[bar].line, staff));
    writeStack(stack, rows.get(key)!, 'row');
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
