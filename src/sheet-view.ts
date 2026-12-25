import { Ink, type Drawing } from './drawings';
import { measure } from './drawn';
import type { Language } from './i18n';
import { LINE, writeNames, type Name } from './note-names';
import { playedLabel } from './played-label';
import type { ScoreNote } from './score';
import type { Section } from './section';

export type Hand = 'left' | 'right';

/** Room around the bar being played, as a part of its height. */
const AROUND = 0.14;
/** Where the line being played comes to rest, as a part of the space it leaves. */
const REST = 0.25;

/** A note that was played, right or wrong. `played` names what was struck instead. */
export interface Result {
  right: boolean;
  played?: string;
  /** Not in time. Shown with one note of those struck together. */
  off?: 'early' | 'late';
}

/** What the player added to a sheet in the editor. */
interface Added {
  names: ReadonlyMap<string, Name>;
  drawings: readonly Drawing[];
  language: Language;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The bar that is some lines above (`lines` < 0) or below another, at `x` or
 * nearest to it. Undefined if there is no such line.
 */
export function barAcross(
  bars: readonly { line: unknown; box: Pick<Box, 'left' | 'width'> }[],
  from: number,
  lines: number,
  x: number,
): number | undefined {
  const all = [...new Set(bars.map(({ line }) => line))];
  const line = all[all.indexOf(bars[from]?.line) + lines];
  if (line === undefined) return undefined;
  const far = ({ left, width }: Pick<Box, 'left' | 'width'>) => Math.max(left - x, x - left - width, 0);
  return bars.reduce<number | undefined>(
    (best, bar, i) => (bar.line === line && (best === undefined || far(bar.box) < far(bars[best].box)) ? i : best),
    undefined,
  );
}

/** A drawn sheet: marks the place that is played, keeps it in view, and tells which note was clicked. */
export class SheetView {
  private bars: { element: Element; box: Box; line: Element | null }[] = [];
  private readonly notes = new Map<string, { element: Element; hand: Hand }>();
  /** The music of one staff in one bar, with its beams and rests. */
  private parts: { element: Element; hand: Hand }[] = [];
  private marked: Element[] = [];
  private results: ReadonlyMap<string, Result> = new Map();
  /** What was struck instead, below the chord or single note it belongs to. */
  private readonly labels = new Map<Element, HTMLElement>();
  private bar = -1;
  private line: Element | null = null;
  /** Where the last move up or down led, and the place across the sheet it keeps to. */
  private column: { bar: number; x: number } | null = null;
  private readonly tint = document.createElement('div');
  private added: Added | null = null;
  private readonly nameLayer = document.createElement('div');
  private gap = 0;

  constructor(
    private readonly area: HTMLElement,
    private readonly host: HTMLElement,
    onPick: (bar: number, note: string | null) => void,
  ) {
    this.tint.className = 'bar-now';
    host.addEventListener('click', ({ clientX, clientY }) => {
      const at = host.getBoundingClientRect();
      const [x, y] = [clientX - at.left, clientY - at.top];
      const bar = this.bars.findIndex(
        ({ box }) => x >= box.left && x < box.left + box.width && y >= box.top && y < box.top + box.height,
      );
      if (bar >= 0) onPick(bar, this.nearest(this.bars[bar].element, clientX));
    });
  }

  /** The bar above or below another. Going on from there keeps to the same column, however wide the bars on the way are. */
  across(from: number, lines: -1 | 1): number | undefined {
    if (this.column?.bar !== from) {
      const { left, width } = this.bars[from].box;
      this.column = { bar: from, x: left + width / 2 };
    }
    const to = barAcross(this.bars, from, lines, this.column.x);
    if (to !== undefined) this.column.bar = to;
    return to;
  }

  /** How many bars there are. */
  get count() {
    return this.bars.length;
  }

  clear() {
    this.host.replaceChildren();
    this.bars = [];
    this.notes.clear();
    this.parts = [];
    this.marked = [];
    this.results = new Map();
    this.labels.clear();
    this.bar = -1;
    this.line = null;
    this.column = null;
  }

  show(pages: readonly string[], added: Added) {
    this.clear();
    this.added = added;
    const parser = new DOMParser();
    const drawings = pages.map((svg) => parser.parseFromString(svg, 'image/svg+xml').documentElement);
    this.host.replaceChildren(this.tint, ...drawings);
    this.tint.hidden = true;
    this.decorate();
    const from = this.host.getBoundingClientRect();
    for (const element of this.host.querySelectorAll('g.measure')) {
      const staves = [...element.querySelectorAll('g.staff')];
      staves.forEach((staff, i) => {
        // The lowest staff is for the left hand. Any above the piano's two belong to a voice.
        const hand = i > 0 && i === staves.length - 1 ? 'left' : 'right';
        for (const layer of staff.querySelectorAll('g.layer')) this.parts.push({ element: layer, hand });
        for (const note of staff.querySelectorAll('g.note')) this.notes.set(note.id, { element: note, hand });
      });
      const edges = staves.flatMap((staff) => {
        const lines = staff.querySelectorAll(':scope > path');
        return lines.length ? [lines[0], lines[lines.length - 1]].map((line) => line.getBoundingClientRect()) : [];
      });
      const top = Math.min(...edges.map((edge) => edge.top));
      const height = Math.max(...edges.map((edge) => edge.bottom)) - top;
      const { left, width } = edges[0] ?? element.getBoundingClientRect();
      const room = Math.max(12, height * AROUND);
      this.bars.push({
        element,
        line: element.closest('g.system'),
        box: { left: left - from.left, top: top - from.top - room, width, height: height + 2 * room },
      });
    }
  }

  /** The names and drawings from the editor, if there are any. */
  private decorate() {
    const { names, drawings } = this.added!;
    if (!names.size && !drawings.length) return;
    const drawn = measure(this.host);
    this.gap = drawn.gap;
    if (drawings.length) {
      const ink = new Ink();
      this.tint.after(ink.behind);
      this.host.append(ink.above);
      ink.show(drawings, drawn);
    }
    if (!names.size) return;
    this.nameLayer.className = 'layer';
    this.host.append(this.nameLayer);
    writeNames(this.nameLayer, drawn, names, this.added!.language);
  }

  /** The language the names are written in. */
  get language() {
    return this.added?.language;
  }

  handOf(note: string): Hand {
    return this.notes.get(note)?.hand ?? 'right';
  }

  get hasLeftHand() {
    return [...this.notes.values()].some(({ hand }) => hand === 'left');
  }

  /** The part of the other hand steps back. Null for both hands. */
  setHand(hand: Hand | null) {
    for (const { element, hand: own } of this.parts) {
      element.classList.toggle('is-resting', hand !== null && hand !== own);
    }
  }

  /** Colour these notes, and no others. */
  mark(notes: Iterable<ScoreNote>) {
    for (const element of this.marked) element.classList.remove('is-current');
    this.marked = [...notes].flatMap(({ ids }) => ids.flatMap((id) => this.notes.get(id)?.element ?? []));
    for (const element of this.marked) element.classList.add('is-current');
  }

  /** Colour the notes that were played right or wrong, by the ids of their heads. */
  showResults(results: ReadonlyMap<string, Result>) {
    const before = this.results;
    this.results = results;
    /** The chords and single notes with a label to write, change or remove. */
    const anchors = new Set<Element>();
    for (const id of new Set([...before.keys(), ...results.keys()])) {
      const [old, now] = [before.get(id), results.get(id)];
      const element = this.notes.get(id)?.element;
      if (!element || (old?.right === now?.right && old?.played === now?.played && old?.off === now?.off)) continue;
      element.classList.toggle('is-good', now?.right === true);
      element.classList.toggle('is-bad', now?.right === false);
      if (old?.played !== now?.played || old?.off !== now?.off) anchors.add(element.closest('g.chord') ?? element);
    }
    for (const anchor of anchors) this.label(anchor);
  }

  private label(anchor: Element) {
    this.labels.get(anchor)?.remove();
    this.labels.delete(anchor);
    const notes = anchor.matches('g.note') ? [anchor] : [...anchor.querySelectorAll('g.note')];
    const heads = notes.map((note) => ({
      played: this.results.get(note.id)?.played,
      off: this.results.get(note.id)?.off,
      box: (note.querySelector('g.notehead') ?? note).getBoundingClientRect(),
    }));
    const played = heads.sort((a, b) => a.box.top - b.box.top).flatMap((head) => head.played ?? []);
    const off = heads.find((head) => head.off)?.off;
    if (!played.length && !off) return;
    const from = this.host.getBoundingClientRect();
    // Clear of the stem, but not of the words under the note, which belong to it as well.
    const stems = [...anchor.querySelectorAll('g.stem')].map((stem) => stem.getBoundingClientRect());
    const bottom = Math.max(...[...heads.map(({ box }) => box), ...stems].map((box) => box.bottom));
    const { left, width, height } = heads[0].box;
    // Below the names that are written there.
    const names = notes.filter(({ id }) => {
      const name = this.added?.names.get(id);
      return name?.style === 'under' && !name.moved;
    }).length;
    const label = playedLabel(played, off);
    label.style.left = `${left + width / 2 - from.left}px`;
    label.style.top = `${bottom - from.top + height * 0.3 + names * this.gap * LINE}px`;
    label.style.fontSize = `${Math.max(10, height * 1.55)}px`;
    this.labels.set(anchor, label);
    this.host.append(label);
  }

  /** The coloured notes turn red for a moment. */
  flashWrong() {
    const red = getComputedStyle(this.host).getPropertyValue('--wrong');
    for (const element of this.marked) element.animate([{ color: red, fill: red }, { color: red, fill: red, offset: 0.6 }, {}], 450);
  }

  /** Mark where the section begins and ends that is repeated, or nothing with null. */
  markSection(section: Section | null) {
    for (const old of this.host.querySelectorAll('.section-end')) old.remove();
    if (!section) return;
    section.forEach((bar, i) => {
      const place = this.bars[bar];
      if (!place) return;
      const { left, top, width, height } = place.box;
      const end = document.createElement('span');
      end.className = i ? 'section-end is-last' : 'section-end';
      Object.assign(end.style, { left: `${left + (i ? width : 0)}px`, top: `${top}px`, height: `${height}px` });
      this.host.append(end);
    });
  }

  /** Shade a written bar. Its line scrolls into view when it is another one than before, or if `always`. */
  goTo(bar: number, always = false) {
    const place = this.bars[bar];
    if (!place) return;
    if (bar !== this.bar) {
      this.bar = bar;
      const { left, top, width, height } = place.box;
      Object.assign(this.tint.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
      });
      this.tint.hidden = false;
    }
    if (place.line === this.line && !always) return;
    const first = this.line === null;
    this.line = place.line;
    this.scrollTo(place.box, first);
  }

  private scrollTo({ top, height }: Box, atOnce: boolean) {
    const { area, host } = this;
    const calm = atOnce || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const above = Math.max(0, (area.clientHeight - height) * REST);
    area.scrollTo({ top: host.offsetTop + top - above, behavior: calm ? 'auto' : 'smooth' });
  }

  private nearest(bar: Element, x: number): string | null {
    let best: { id: string; far: number } | null = null;
    for (const { id, element } of [...bar.querySelectorAll('g.note')].map((element) => ({ id: element.id, element }))) {
      const box = (element.querySelector('g.notehead') ?? element).getBoundingClientRect();
      const far = Math.abs(box.left + box.width / 2 - x);
      if (!best || far < best.far) best = { id, far };
    }
    return best?.id ?? null;
  }
}
