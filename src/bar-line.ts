/** The row of boxes under a sheet, one for each bar: shows the place in the piece, and goes to another. */

import type { Grade } from './perform';
import type { Section } from './section';

const GRADES: readonly Grade[] = ['good', 'fair', 'bad'];
/** The least width of a box with the gap beside it, in px. Longer pieces share boxes between bars. */
const LEAST = 5;
/** An end of the section is grabbed this far from it, in px. */
const GRIP = 12;

/** How many bars go in one box: 1, 2, 4 and so on. */
export function barsPerBox(bars: number, width: number): number {
  let share = 1;
  while (width > 0 && (Math.ceil(bars / share) * LEAST) > width) share *= 2;
  return share;
}

export class BarLine {
  private bars = 0;
  private share = 1;
  private now = 0;
  private boxes: HTMLElement[] = [];
  private held = false;
  private grades: ReadonlyMap<number, Grade> | null = null;
  /** The bars that are repeated. Null if nothing is, and the row has no ends to move. */
  private section: Section | null = null;
  private readonly frame = document.createElement('span');

  constructor(
    private readonly host: HTMLElement,
    private readonly onPick: (bar: number) => void,
    private readonly describe: (bar: number, bars: number) => string,
    private readonly onSection: (section: Section) => void,
  ) {
    host.tabIndex = 0;
    this.frame.className = 'loop-frame';
    host.setAttribute('role', 'slider');
    new ResizeObserver(() => {
      // A whole number of the screen's own pixels, or some gaps vanish when the browser is zoomed out.
      // The bit extra is for zoom levels such as 90 %, where a pixel comes out just under one.
      host.style.setProperty('--hairline', `${(Math.max(1, Math.round(devicePixelRatio)) + 0.05) / devicePixelRatio}px`);
      if (this.bars && barsPerBox(this.bars, host.clientWidth) !== this.share) this.build();
    }).observe(host);
    const boxAt = (event: PointerEvent) => {
      const { left, width } = host.getBoundingClientRect();
      const box = Math.floor(((event.clientX - left) / width) * this.boxes.length);
      return Math.max(0, Math.min(this.boxes.length - 1, box));
    };
    const pick = (box: number) => {
      const bar = box * this.share;
      // Within the box of the current bar, stay.
      if (Math.floor(this.now / this.share) * this.share !== bar) onPick(bar);
    };
    /** While a section is chosen: the box at its other end. */
    let anchor: number | null = null;
    let pressed = 0;
    host.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !this.bars) return;
      this.held = true;
      host.setPointerCapture(event.pointerId);
      pressed = boxAt(event);
      anchor = this.section && this.gripAt(event.clientX);
      if (!this.section) pick(pressed);
    });
    host.addEventListener('pointermove', (event) => {
      if (!this.held) {
        host.classList.toggle('is-end', this.gripAt(event.clientX) !== null);
        return;
      }
      const box = boxAt(event);
      if (!this.section) {
        pick(box);
        return;
      }
      if (anchor === null && box !== pressed) anchor = pressed;
      if (anchor === null) return;
      const [first, last] = [Math.min(anchor, box) * this.share, Math.min(this.bars, (Math.max(anchor, box) + 1) * this.share) - 1];
      if (first !== this.section[0] || last !== this.section[1]) this.onSection([first, last]);
    });
    host.addEventListener('pointerup', () => {
      // Only a click goes to a bar here, as dragging chooses the section.
      if (this.held && this.section && anchor === null) pick(pressed);
      this.held = false;
    });
    host.addEventListener('pointercancel', () => (this.held = false));
    // Text selected elsewhere on the page would be dragged instead.
    host.addEventListener('dragstart', (event) => event.preventDefault());
    // The arrows work anywhere on the page, see sheet-page.ts.
    host.addEventListener('keydown', (event) => {
      const to = { Home: 0, End: this.bars - 1 }[event.key];
      if (to === undefined || !this.bars) return;
      event.preventDefault();
      const bar = Math.max(0, Math.min(this.bars - 1, to));
      if (bar !== this.now) this.onPick(bar);
    });
  }

  /** Colour bars by how they went, and not by whether they are past. Of bars that share a box, the worst counts. */
  grade(grades: ReadonlyMap<number, Grade> | null) {
    this.grades = grades;
    this.host.classList.toggle('is-graded', grades !== null);
    const worst = new Map<number, Grade>();
    for (const [bar, grade] of grades ?? []) {
      const box = Math.floor(bar / this.share);
      const other = worst.get(box);
      if (!other || GRADES.indexOf(grade) > GRADES.indexOf(other)) worst.set(box, grade);
    }
    this.boxes.forEach((box, i) => {
      for (const grade of GRADES) box.classList.toggle(`is-${grade}`, worst.get(i) === grade);
    });
  }

  /** The end of the section at this place, told by the box at the other end. */
  private gripAt(x: number): number | null {
    if (!this.section || !this.boxes.length) return null;
    const { left, right } = this.frame.getBoundingClientRect();
    const [first, last] = this.section.map((bar) => Math.floor(bar / this.share));
    const [toLeft, toRight] = [Math.abs(x - left), Math.abs(x - right)];
    if (Math.min(toLeft, toRight) > GRIP) return null;
    return toLeft < toRight ? last : first;
  }

  /** Mark the bars that are repeated, all or some, or none with null. */
  mark(section: Section | null) {
    this.section = section;
    const { frame, host, boxes, share } = this;
    host.classList.toggle('has-section', section !== null);
    if (!section) host.classList.remove('is-end');
    const [first, last] = (section ?? [0, this.bars - 1]).map((bar) => Math.floor(bar / share));
    boxes.forEach((box, i) => box.classList.toggle('is-outside', i < first || i > last));
    frame.hidden = !section;
    frame.style.left = `${(first / boxes.length) * 100}%`;
    frame.style.right = `${(1 - (last + 1) / boxes.length) * 100}%`;
  }

  show(bars: number) {
    this.bars = bars;
    this.now = 0;
    this.grades = null;
    this.build();
  }

  goTo(bar: number) {
    this.now = bar;
    const at = Math.floor(bar / this.share);
    this.boxes.forEach((box, i) => {
      box.classList.toggle('is-past', i < at);
      box.classList.toggle('is-now', i === at);
    });
    this.host.ariaValueNow = String(bar + 1);
    this.host.ariaValueText = this.host.title = this.bars ? this.describe(bar, this.bars) : '';
  }

  /** How much of this bar was played, from 0 to 1. Null where time does not matter. */
  fill(bar: number, part: number | null) {
    const { host, now, share } = this;
    if (part === null) {
      host.style.removeProperty('--filled');
      return;
    }
    const box = Math.floor(now / share);
    // Where one bar goes over into another, the box may be a moment ahead of the time, or behind it.
    const other = part > 0.5 ? 0 : 1;
    const filled = Math.floor(bar / share) === box ? (bar - box * share + part) / share : other;
    host.style.setProperty('--filled', `${Math.min(1, filled) * 100}%`);
  }

  private build() {
    this.share = barsPerBox(this.bars, this.host.clientWidth);
    this.boxes = Array.from({ length: Math.ceil(this.bars / this.share) }, () => document.createElement('i'));
    this.host.replaceChildren(...this.boxes, this.frame);
    this.host.classList.toggle('is-dense', this.boxes.length * 12 > this.host.clientWidth);
    this.host.ariaValueMin = '1';
    this.host.ariaValueMax = String(this.bars);
    this.goTo(this.now);
    this.grade(this.grades);
    this.mark(this.section);
  }
}
