/** The tempo wheel: turn it by dragging, scrolling or with the arrow keys. */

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
  }

  /** What it can be turned to. A sheet may show a value beyond the range, which it does not leave by itself. */
  private get reach() {
    const { min, max } = this.range;
    return { low: Math.min(min, this.value), high: Math.max(max, this.value) };
  }

  private turnTo(value: number) {
    const { low, high } = this.reach;
    const next = Math.max(low, Math.min(high, Math.round(value / this.range.step) * this.range.step));
    if (next === this.value) return;
    this.show(next);
    this.onTurn(next);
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
