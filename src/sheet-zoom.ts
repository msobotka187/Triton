/**
 * Ctrl and the mouse wheel over a sheet change the size of its notes, where the
 * browser would zoom the whole page. The page decides whether the lines then
 * break anew to fit, or stay as they are and reach beyond the edges.
 */

/** Much like the steps of a browser. */
const LEVELS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
export const SIZES = { min: LEVELS[0], max: LEVELS[LEVELS.length - 1] };

/** Turned by this much, the wheel changes the size by a step. One click of a mouse wheel is more; a touchpad sends little by little. */
const TURN = 40;
/** What a line of text counts for, where the browser turns the wheel by lines. */
const LINE = 20;
/** Draw once the wheel has rested this long, in ms. Until then the old drawing is stretched. */
const REST = 140;
/** The size stays written over the sheet this long, in ms. */
const SHOWN = 1200;

export function nextSize(size: number, bigger: boolean, most = Infinity): number {
  const levels = LEVELS.filter((level) => level <= most + 0.001);
  const next = bigger ? levels.find((level) => level > size + 0.001) : levels.findLast((level) => level < Math.min(size, most) - 0.001);
  return next ?? size;
}

interface Zoomed {
  /** What scrolls, and the drawing in it. */
  area: HTMLElement;
  host: HTMLElement;
  size: number;
  /** Show the sheet in its new size, which ends in `replace`. */
  redraw(): void;
  /** The largest size there is room for. */
  most?(): number;
  /** Whether the page itself scrolls to the right place. Otherwise what is under the mouse stays there. */
  follows(): boolean;
}

export class SheetZoom {
  /** The size of the drawing on the screen, while another one is wanted. */
  private shown: number | null = null;
  private turned = 0;
  private timer = 0;
  private labelTimer = 0;
  private mouse = { x: 0, y: 0 };
  private readonly label = document.createElement('p');

  constructor(private readonly sheet: Zoomed) {
    this.label.className = 'sheet-note is-toast';
    this.label.hidden = true;
    sheet.area.after(this.label);
    sheet.area.addEventListener('wheel', (event) => this.onWheel(event), { passive: false });
  }

  /** Whether the old drawing is stretched, so that places on it are not where they seem. */
  get waiting() {
    return this.shown !== null;
  }

  /** `show` replaces the drawing by one of this size. */
  replace(size: number, show: () => void) {
    const { area, host } = this.sheet;
    const place = this.waiting && !this.sheet.follows() ? placeAt(host, this.mouse) : null;
    this.release();
    show();
    if (place) {
      const { x, y } = pointOf(host, place);
      area.scrollLeft += x - this.mouse.x;
      area.scrollTop += y - this.mouse.y;
    }
    // The wheel may have turned on while this one was drawn.
    if (size === this.sheet.size) this.shown = null;
    else if (this.waiting) this.stretch((this.shown = size));
  }

  private onWheel(event: WheelEvent) {
    if (!event.ctrlKey) return;
    event.preventDefault();
    const { sheet } = this;
    // Not while something is dragged over the sheet.
    if (!sheet.host.childElementCount || event.buttons) return;
    const by = event.deltaMode ? event.deltaY * LINE : event.deltaY;
    this.turned = Math.sign(by) === Math.sign(this.turned) ? this.turned + by : by;
    if (Math.abs(this.turned) < TURN) return;
    const size = nextSize(sheet.size, this.turned < 0, sheet.most?.());
    this.turned = 0;
    if (size !== sheet.size) {
      this.mouse = { x: event.clientX, y: event.clientY };
      this.shown ??= sheet.size;
      sheet.size = size;
      this.stretch(this.shown);
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => sheet.redraw(), REST);
    }
    this.label.textContent = sheet.size.toLocaleString(document.documentElement.lang || undefined, { style: 'percent' });
    this.label.hidden = false;
    clearTimeout(this.labelTimer);
    this.labelTimer = window.setTimeout(() => (this.label.hidden = true), SHOWN);
  }

  /** Show a drawing of one size as if it had the size that is wanted, around the mouse. */
  private stretch(from: number) {
    const { host, size } = this.sheet;
    this.release();
    const { left, top } = host.getBoundingClientRect();
    host.style.transformOrigin = `${this.mouse.x - left}px ${this.mouse.y - top}px`;
    host.style.transform = `scale(${size / from})`;
    host.classList.add('is-stretched');
  }

  private release() {
    const { host } = this.sheet;
    host.classList.remove('is-stretched');
    host.style.transform = '';
  }
}

/** A place in the music, which is somewhere else once the lines break differently. */
interface Place {
  bar: number;
  /** How far across and down in the bar. */
  across: number;
  down: number;
}

const barsOf = (host: HTMLElement) => [...host.querySelectorAll('g.measure')];

function placeAt(host: HTMLElement, { x, y }: { x: number; y: number }): Place | null {
  let best: Place | null = null;
  let least = Infinity;
  for (const [bar, element] of barsOf(host).entries()) {
    const { left, top, bottom, width, height } = element.getBoundingClientRect();
    const far = Math.max(top - y, y - bottom, 0);
    if (far < least && height) [best, least] = [{ bar, across: (x - left) / width, down: (y - top) / height }, far];
  }
  return best;
}

function pointOf(host: HTMLElement, { bar, across, down }: Place) {
  const { left, top, width, height } = barsOf(host)[bar].getBoundingClientRect();
  return { x: left + across * width, y: top + down * height };
}
