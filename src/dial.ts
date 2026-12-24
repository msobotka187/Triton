/** The tempo wheel: turn it by dragging, scrolling or with the arrow keys, or type into the number beside it. */

/** Degrees from the lowest to the highest value, and where the lowest points (0 is right). */
const SWEEP = 240;
const FIRST = -210;
const TICKS = 9;

const at = (degrees: number, radius: number) => {
  const angle = (degrees * Math.PI) / 180;
  return `${(30 + radius * Math.cos(angle)).toFixed(2)} ${(30 + radius * Math.sin(angle)).toFixed(2)}`;
};

export class Dial {
  private value: number;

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
    host.innerHTML = `<svg viewBox="-2 -2 64 60" fill="none" aria-hidden="true">${ticks.join('')}<circle class="knob" cx="30" cy="30" r="20"/><path class="needle" d="M30 30h17.500"/></svg>`;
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
    const { min, max } = this.range;
    const turned = (Math.max(min, Math.min(max, value)) - min) / (max - min);
    this.host.setAttribute('aria-valuenow', String(value));
    this.host.setAttribute('aria-valuetext', `${value} bpm`);
    this.host.querySelector('.needle')!.setAttribute('transform', `rotate(${FIRST + turned * SWEEP} 30 30)`);
    this.host
      .querySelectorAll('.tick')
      .forEach((tick, i) => tick.classList.toggle('is-lit', i <= turned * (TICKS - 1) + 0.01));
    // The tempo of a sheet may change while a new one is typed.
    if (document.activeElement !== this.number) this.write(value);
  }

  /** What it can be turned to. A sheet may show a value beyond the range, which it does not leave by itself. */
  private get reach() {
    const { min, max } = this.range;
    return { low: Math.min(min, this.value), high: Math.max(max, this.value) };
  }

  private write(value: number) {
    this.number.value = String(value);
    this.fitNumber();
  }

  /** Only as wide as its digits, so "bpm" stays next to them. */
  private fitNumber() {
    this.number.style.width = `${Math.max(1, this.number.value.length)}ch`;
  }

  /** The wheel turns in steps; a typed number is taken as it is. */
  private turnTo(value: number, step = this.range.step) {
    const { low, high } = this.reach;
    const next = Math.max(low, Math.min(high, Math.round(value / step) * step));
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
      if (typed && typed !== before) this.turnTo(Number(typed), 1);
      this.write(this.value);
    });
  }

  private listen() {
    const { host, range } = this;
    /** Where the finger is around the knob, and the unrounded value there. */
    let grip: { angle: number; value: number } | null = null;
    const angleOf = ({ clientX, clientY }: PointerEvent) => {
      const box = host.getBoundingClientRect();
      const [x, y] = [clientX - box.left - box.width / 2, clientY - box.top - box.height * (32 / 60)];
      return (Math.atan2(y, x) * 180) / Math.PI;
    };
    host.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      host.setPointerCapture(event.pointerId);
      grip = { angle: angleOf(event), value: this.value };
    });
    host.addEventListener('pointermove', (event) => {
      if (!grip) return;
      const angle = angleOf(event);
      // The short way round, so crossing the left-hand side does not jump.
      const turned = ((angle - grip.angle + 540) % 360) - 180;
      const value = grip.value + (turned / SWEEP) * (range.max - range.min);
      const { low, high } = this.reach;
      grip = { angle, value: Math.max(low, Math.min(high, value)) };
      this.turnTo(grip.value);
    });
    for (const type of ['pointerup', 'pointercancel']) host.addEventListener(type, () => (grip = null));
    host.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        this.turnTo(this.value - Math.sign(event.deltaY) * range.step);
      },
      { passive: false },
    );
    host.addEventListener('keydown', (event) => {
      const { min, max, step } = range;
      const to = {
        ArrowUp: this.value + step,
        ArrowRight: this.value + step,
        ArrowDown: this.value - step,
        ArrowLeft: this.value - step,
        Home: min,
        End: max,
      }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      this.turnTo(to);
    });
  }
}
