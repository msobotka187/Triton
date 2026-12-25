import { Ink, type Drawing, type Point } from './drawings';
import { barAt, measure, type Box, type Drawn, type DrawnNote } from './drawn';
import { ghost } from './glyphs';
import type { Language } from './i18n';
import { SIZE, writeNames, type Name } from './note-names';
import type { Offset } from './notation';

/** A new note under the mouse. */
export interface Ghost {
  x: number;
  y: number;
  type: string;
  rest: boolean;
  dotted: boolean;
  sign: number | null;
  down: boolean;
  /** How far lines beyond the staff are from the note, in half spaces. */
  ledgers: number[];
  name: { text: string; y: number } | null;
}

const layer = (name: string) => {
  const element = document.createElement('div');
  element.className = `layer ${name}`;
  return element;
};

const inside = ({ left, top, right, bottom }: Box, area: Box) =>
  left >= area.left && right <= area.right && top >= area.top && bottom <= area.bottom;

/** The sheet in the editor: draws what is selected, written and drawn on it, and finds things on it. */
export class EditView {
  drawn: Drawn = { gap: 8, bars: [], notes: new Map() };
  readonly ink = new Ink();
  private readonly tints = layer('tints');
  private readonly names = layer('names');
  private readonly marks = layer('marks');
  private chosen: ReadonlySet<string> = new Set();

  constructor(private readonly host: HTMLElement) {}

  clear() {
    this.host.replaceChildren();
    this.drawn = { gap: 8, bars: [], notes: new Map() };
    this.chosen = new Set();
  }

  show(pages: readonly string[]) {
    const parser = new DOMParser();
    const sheets = pages.map((svg) => parser.parseFromString(svg, 'image/svg+xml').documentElement);
    this.host.replaceChildren(this.tints, this.ink.behind, ...sheets, this.ink.above, this.names, this.marks);
    this.chosen = new Set();
    this.drawn = measure(this.host);
  }

  /** The same drawing has another size on the screen. */
  resized() {
    this.drawn = measure(this.host);
  }

  /** A place on the screen, from the corner of the sheet. */
  pointAt({ clientX, clientY }: { clientX: number; clientY: number }): Point {
    const { left, top } = this.host.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  }

  /** `merged` draws notes that follow each other as one. */
  select(chosen: ReadonlySet<string>, drawings: ReadonlySet<Drawing>, merged: boolean) {
    const { notes, gap } = this.drawn;
    for (const id of this.chosen) if (!chosen.has(id)) notes.get(id)?.element.classList.remove('is-chosen');
    for (const id of chosen) notes.get(id)?.element.classList.add('is-chosen');
    this.chosen = new Set(chosen);
    const pad = gap * 0.8;
    const boxes = merged ? this.runs(chosen) : [...chosen].flatMap((id) => notes.get(id)?.box ?? []);
    for (const drawing of drawings) {
      const box = this.ink.boxOf(drawing);
      if (box) boxes.push(box);
    }
    this.tints.replaceChildren(
      ...boxes.map(({ left, top, right, bottom }) => {
        const tint = document.createElement('i');
        tint.style.cssText = `left:${left - pad}px;top:${top - pad}px;width:${right - left + 2 * pad}px;height:${bottom - top + 2 * pad}px`;
        return tint;
      }),
    );
  }

  writeNames(names: ReadonlyMap<string, Name>, language: Language) {
    writeNames(this.names, this.drawn, names, language, this.chosen);
  }

  /** Shows the names of these notes so far from where they were, in px. */
  dragNames(notes: ReadonlySet<string>, x: number, y: number) {
    for (const label of this.labelsOf(notes)) {
      label.classList.add('is-moving');
      // As large as it will be, also if it stood inside its note.
      label.style.fontSize = `${this.drawn.gap * SIZE}px`;
      label.style.translate = `${x}px ${y}px`;
    }
  }

  /** Where the names of these notes are now. */
  placesOf(notes: ReadonlySet<string>): Map<string, Offset> {
    const { left, top } = this.host.getBoundingClientRect();
    return new Map(
      this.labelsOf(notes).map((label) => {
        const id = label.dataset.note!;
        const { box } = this.drawn.notes.get(id)!;
        const at = label.getBoundingClientRect();
        const x = at.left + at.width / 2 - left - (box.left + box.right) / 2;
        const y = at.top + at.height / 2 - top - (box.top + box.bottom) / 2;
        return [id, [x / this.drawn.gap, y / this.drawn.gap]];
      }),
    );
  }

  private labelsOf(notes: ReadonlySet<string>) {
    return ([...this.names.children] as HTMLElement[]).filter(({ dataset }) => notes.has(dataset.note!));
  }

  /** The note or rest within `reach` px. */
  noteAt({ x, y }: Point, reach: number): string | null {
    let best: string | null = null;
    let least = Infinity;
    for (const { id, box } of this.drawn.notes.values()) {
      const [dx, dy] = [Math.max(box.left - x, x - box.right, 0), Math.max(box.top - y, y - box.bottom, 0)];
      if (dx > reach || dy > reach) continue;
      const far = Math.hypot(dx, dy) + Math.hypot(x - (box.left + box.right) / 2, y - (box.top + box.bottom) / 2) / 1000;
      if (far < least) [best, least] = [id, far];
    }
    return best;
  }

  drawingAt(point: Point, reach: number): Drawing | null {
    return this.ink.at(point, reach);
  }

  /** What lies within an area. Rests count only where there are no notes. */
  within(area: Box, drawings: readonly Drawing[]) {
    const found = [...this.drawn.notes.values()].filter(({ box }) => {
      const [x, y] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
      return x >= area.left && x <= area.right && y >= area.top && y <= area.bottom;
    });
    const notes = found.filter(({ rest }) => !rest);
    return {
      notes: (notes.length ? notes : found).map(({ id }) => id),
      drawings: drawings.filter((drawing) => {
        const box = this.ink.boxOf(drawing);
        return box && inside(box, area);
      }),
    };
  }

  showArea(area: Box | null) {
    this.mark('area', area && `left:${area.left}px;top:${area.top}px;width:${area.right - area.left}px;height:${area.bottom - area.top}px`);
  }

  /** The place where the next note from the piano goes. */
  showCursor(place: { bar: number; staff: number; x: number } | null) {
    const staff = place && this.drawn.bars[place.bar]?.staves[place.staff];
    const { gap } = this.drawn;
    this.mark('cursor', staff ? `left:${place.x - gap}px;top:${staff.top - gap * 1.5}px;width:${gap * 2}px;height:${staff.bottom - staff.top + gap * 3}px` : null);
  }

  private mark(kind: string, style: string | null) {
    let mark = this.marks.querySelector<HTMLElement>(`.${kind}`);
    if (!style) {
      mark?.remove();
      return;
    }
    if (!mark) {
      mark = document.createElement('i');
      mark.className = kind;
      this.marks.append(mark);
    }
    mark.style.cssText = style;
  }

  showGhost(note: Ghost | null) {
    this.marks.querySelector('.ghost')?.remove();
    if (!note) return;
    const { gap } = this.drawn;
    const scale = gap / 250;
    const body = ghost(note.type, { ...note, ledgers: note.ledgers.map((far) => far * 125) });
    const text = note.name && `<text x="${gap * 0.6}" y="${note.name.y - note.y}" font-size="${gap * 2}">${note.name.text}</text>`;
    this.marks.insertAdjacentHTML(
      'beforeend',
      `<svg class="ghost" style="left:${note.x}px;top:${note.y}px"><g transform="scale(${scale})">${body}</g>${text ?? ''}</svg>`,
    );
  }

  /** The bar and staff nearest to a point. */
  staffAt({ x, y }: Point): { bar: number; staff: number } | null {
    const bar = barAt(this.drawn, x, y);
    if (bar < 0) return null;
    const far = ({ top, bottom }: { top: number; bottom: number }) => Math.max(top - y, y - bottom, 0);
    const { staves } = this.drawn.bars[bar];
    const staff = staves.reduce((best, one, i) => (far(one) < far(staves[best]) ? i : best), 0);
    return { bar, staff };
  }

  /** Boxes around notes of a staff with nothing else between them. */
  private runs(chosen: ReadonlySet<string>): Box[] {
    if (!chosen.size) return [];
    const staves = new Map<string, DrawnNote[]>();
    for (const note of this.drawn.notes.values()) {
      const key = `${note.bar}:${note.staff}`;
      const all = staves.get(key);
      if (all) all.push(note);
      else staves.set(key, [note]);
    }
    const boxes: Box[] = [];
    for (const all of staves.values()) {
      all.sort((a, b) => a.box.left - b.box.left);
      let open = false;
      for (const { id, box } of all) {
        const last = boxes[boxes.length - 1];
        if (!chosen.has(id)) open = false;
        else if (open) {
          last.top = Math.min(last.top, box.top);
          last.right = Math.max(last.right, box.right);
          last.bottom = Math.max(last.bottom, box.bottom);
        } else {
          boxes.push({ ...box });
          open = true;
        }
      }
    }
    return boxes;
  }
}
