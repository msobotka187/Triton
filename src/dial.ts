/** The tempo wheel: turn it by dragging, scrolling or with the arrow keys, or type into the number beside it. */

/** Degrees from the lowest to the highest value, and where the lowest points (0 is right). */
const SWEEP = 240;
const FIRST = -210;
const TICKS = 9;

/** How far from the middle the dot for the original tempo is, and how close to it a click counts: in the drawing, and at least in px. */
const DOT = 36.5;
const NEAR = 11;
const FINGER = 20;
/** Dragged this close to the original tempo, in bpm, the wheel catches there. */
const CATCH = 4;
/** Scrolled to it, the wheel stays there this long, in ms. */
const HOLD = 300;

/** The next tempo when scrolling, or with the arrow keys: a whole step, or the original on the way there. */
export function stepFrom(value: number, up: boolean, step: number, original: number | null): number {
  const next = up ? (Math.floor(value / step) + 1) * step : (Math.ceil(value / step) - 1) * step;
  const passes = original !== null && (up ? original > value && original < next : original < value && original > next);
  return passes ? original : next;
}

/** The tempo for a place the wheel is dragged to. */
export function dragTo(value: number, step: number, original: number | null): number {
  return original !== null && Math.abs(value - original) < CATCH ? original : Math.round(value / step) * step;
}

const at = (degrees: number, radius: number) => {
  const angle = (degrees * Math.PI) / 180;
  return `${(30 + radius * Math.cos(angle)).toFixed(2)} ${(30 + radius * Math.sin(angle)).toFixed(2)}`;
};

export class Dial {
  private value: number;
  /** The tempo the sheet itself has, if it has one. */
  private original: number | null = null;

  constructor(
    private readonly host: HTMLElement,
    private readonly number: HTMLInputElement,
    private readonly range: { min: number; max: number; step: number; start: number },
    private readonly onTurn: (value: number) => void,
  ) {
    this.value = range.start;
    const ticks = Array.from({ length: TICKS }, (_, i) => {
      const angle = FIRST + (i * SWEEP) / (TICKS - 1);
      return `<path class="tick" d="M${at(angle, 26)}L${at(angle, 31)}"/>`;
    });
    host.innerHTML = `<svg viewBox="-2 -2 64 60" fill="none" aria-hidden="true">${ticks.join('')}<circle class="knob" cx="30" cy="30" r="20"/><path class="needle" d="M30 30h17.500"/><g class="original" hidden><title></title><circle class="around" r="${NEAR}"/><circle class="dot" r="2.800"/></g></svg>`;
    host.tabIndex = 0;
    host.setAttribute('role', 'slider');
    host.setAttribute('aria-valuemin', String(range.min));
    host.setAttribute('aria-valuemax', String(range.max));
    this.listen();
    this.listenToNumber();
    this.show(this.value);
  }

  show(value: number) {
    this.value = value;
    const turned = this.turned(value);
    this.host.setAttribute('aria-valuenow', String(value));
    this.host.setAttribute('aria-valuetext', `${value} bpm`);
    this.host.querySelector('.needle')!.setAttribute('transform', `rotate(${FIRST + turned * SWEEP} 30 30)`);
    this.host
      .querySelectorAll('.tick')
      .forEach((tick, i) => tick.classList.toggle('is-lit', i <= turned * (TICKS - 1) + 0.01));
    this.host.querySelector('.original')!.classList.toggle('is-here', value === this.original);
    // The tempo of a sheet may change while a new one is typed.
    if (document.activeElement !== this.number) this.write(value);
  }

  /** Put a dot at the original tempo, to go back to, or none. */
  mark(original: number | null) {
    if (original === this.original) return;
    this.original = original;
    const dot = this.host.querySelector('.original')!;
    dot.toggleAttribute('hidden', original === null);
    if (original === null) return;
    dot.querySelector('title')!.textContent = `${original} bpm`;
    dot.setAttribute('transform', `translate(${at(this.angle(original), DOT)})`);
    dot.classList.toggle('is-here', this.value === original);
  }

  /** How far a value is on the way from the lowest to the highest. */
  private turned(value: number) {
    const { min, max } = this.range;
    return (Math.max(min, Math.min(max, value)) - min) / (max - min);
  }

  private angle(value: number) {
    return FIRST + this.turned(value) * SWEEP;
  }

  /** What it can be turned to. A sheet may show a value beyond the range, which it does not leave by itself. */
  private get reach() {
    const { min, max } = this.range;
    const all = [this.value, this.original ?? this.value];
    return { low: Math.min(min, ...all), high: Math.max(max, ...all) };
  }

  private write(value: number) {
    this.number.value = String(value);
    this.fitNumber();
  }

  /** Only as wide as its digits, so "bpm" stays next to them. */
  private fitNumber() {
    this.number.style.width = `${Math.max(1, this.number.value.length)}ch`;
  }

  private turnTo(value: number) {
    const { low, high } = this.reach;
    const next = Math.max(low, Math.min(high, value));
    if (next === this.value) return;
    this.show(next);
    this.onTurn(next);
  }

  private listenToNumber() {
    const { number } = this;
    let before = '';
    let entered = false;
    number.addEventListener('focus', () => {
      before = number.value;
      entered = true;
    });
    // The first click selects the number, to type over it. The next one places the cursor.
    number.addEventListener('click', () => {
      if (entered) number.setSelectionRange(0, number.value.length);
      entered = false;
    });
    number.addEventListener('input', () => {
      number.value = number.value.replace(/\D/g, '');
      this.fitNumber();
    });
    number.addEventListener('keydown', ({ key }) => {
      if (key === 'Escape') number.value = before;
      if (key === 'Enter' || key === 'Escape') number.blur();
    });
    number.addEventListener('blur', () => {
      const typed = number.value;
      if (typed && typed !== before) this.turnTo(Number(typed));
      this.write(this.value);
    });
  }

  private listen() {
    const { host, range } = this;
    /** Where the finger is around the knob, and the unrounded value there. `back` is for a click on the dot, unless it turns into a drag. */
    let grip: { angle: number; value: number; back: boolean } | null = null;
    let held = 0;
    /** The place from the middle of the knob, in px. */
    const placeOf = ({ clientX, clientY }: PointerEvent) => {
      const box = host.getBoundingClientRect();
      return { x: clientX - box.left - box.width / 2, y: clientY - box.top - box.height * (32 / 60), unit: box.width / 64 };
    };
    const angleOf = (event: PointerEvent) => {
      const { x, y } = placeOf(event);
      return (Math.atan2(y, x) * 180) / Math.PI;
    };
    const onDot = (event: PointerEvent) => {
      if (this.original === null) return false;
      const { x, y, unit } = placeOf(event);
      const angle = (this.angle(this.original) * Math.PI) / 180;
      const far = Math.hypot(x - DOT * unit * Math.cos(angle), y - DOT * unit * Math.sin(angle));
      return far < Math.max(NEAR * unit, event.pointerType === 'touch' ? FINGER : 0);
    };
    const step = (up: boolean) => stepFrom(this.value, up, range.step, this.original);
    host.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      host.setPointerCapture(event.pointerId);
      grip = { angle: angleOf(event), value: this.value, back: onDot(event) };
    });
    host.addEventListener('pointermove', (event) => {
      if (!grip) return;
      const angle = angleOf(event);
      // The short way round, so crossing the left-hand side does not jump.
      const turned = ((angle - grip.angle + 540) % 360) - 180;
      // A finger is never quite still.
      if (grip.back && Math.abs(turned) < 6) return;
      const value = grip.value + (turned / SWEEP) * (range.max - range.min);
      const { low, high } = this.reach;
      grip = { angle, value: Math.max(low, Math.min(high, value)), back: false };
      this.turnTo(dragTo(grip.value, range.step, this.original));
    });
    host.addEventListener('pointerup', () => {
      if (grip?.back && this.original !== null) this.turnTo(this.original);
      grip = null;
    });
    host.addEventListener('pointercancel', () => (grip = null));
    host.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        if (!event.deltaY || event.timeStamp - held < HOLD) return;
        const before = this.value;
        this.turnTo(step(event.deltaY < 0));
        if (this.value === this.original && this.value !== before) held = event.timeStamp;
      },
      { passive: false },
    );
    host.addEventListener('keydown', (event) => {
      const { min, max } = range;
      const to = {
        ArrowUp: step(true),
        ArrowRight: step(true),
        ArrowDown: step(false),
        ArrowLeft: step(false),
        Home: min,
        End: max,
      }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      this.turnTo(to);
    });
  }
}
