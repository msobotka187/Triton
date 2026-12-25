/** The row of boxes under a sheet, one for each bar: shows the place in the piece, and goes to another. */

import type { Grade } from './perform';

const GRADES: readonly Grade[] = ['good', 'fair', 'bad'];
/** The least width of a box with the gap beside it, in px. Longer pieces share boxes between bars. */
const LEAST = 5;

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

  constructor(
    private readonly host: HTMLElement,
    private readonly onPick: (bar: number) => void,
    private readonly describe: (bar: number, bars: number) => string,
  ) {
    host.tabIndex = 0;
    host.setAttribute('role', 'slider');
    new ResizeObserver(() => {
      // A whole number of the screen's own pixels, or some gaps vanish when the browser is zoomed out.
      // The bit extra is for zoom levels such as 90 %, where a pixel comes out just under one.
      host.style.setProperty('--hairline', `${(Math.max(1, Math.round(devicePixelRatio)) + 0.05) / devicePixelRatio}px`);
      if (this.bars && barsPerBox(this.bars, host.clientWidth) !== this.share) this.build();
    }).observe(host);
    const pick = (event: PointerEvent) => {
      const { left, width } = host.getBoundingClientRect();
      const box = Math.floor(((event.clientX - left) / width) * this.boxes.length);
      const bar = Math.max(0, Math.min(this.boxes.length - 1, box)) * this.share;
      // Within the box of the current bar, stay.
      if (Math.floor(this.now / this.share) * this.share !== bar) onPick(bar);
    };
    host.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !this.bars) return;
      this.held = true;
      host.setPointerCapture(event.pointerId);
      pick(event);
    });
    host.addEventListener('pointermove', (event) => this.held && pick(event));
    for (const type of ['pointerup', 'pointercancel'] as const) host.addEventListener(type, () => (this.held = false));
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

  private build() {
    this.share = barsPerBox(this.bars, this.host.clientWidth);
    this.boxes = Array.from({ length: Math.ceil(this.bars / this.share) }, () => document.createElement('i'));
    this.host.replaceChildren(...this.boxes);
    this.host.classList.toggle('is-dense', this.boxes.length * 12 > this.host.clientWidth);
    this.host.ariaValueMin = '1';
    this.host.ariaValueMax = String(this.bars);
    this.goTo(this.now);
    this.grade(this.grades);
  }
}
