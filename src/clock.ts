/** The time played and the time left, shown while the app plays by itself. */

/** Both in quarter notes, and how long one lasts, in seconds. */
export interface Time {
  done: number;
  whole: number;
  quarter: number;
}

/** Minutes and seconds. */
function written(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** What to write for a time. Both change in the same moment. */
export function readTime({ done, whole, quarter }: Time): { done: string; left: string; share: number } {
  const at = Math.max(0, Math.min(whole, done));
  const seconds = Math.floor(at * quarter + 1e-6);
  const left = Math.max(0, Math.ceil(whole * quarter - 1e-6) - seconds);
  return { done: written(seconds), left: `−${written(left)}`, share: whole ? at / whole : 0 };
}

export class Clock {
  private frame = 0;
  private readonly texts: readonly HTMLElement[];

  /** @param host holds two texts, and may have a bar between them that follows `--done` */
  constructor(private readonly host: HTMLElement) {
    this.texts = [...host.querySelectorAll('span')];
  }

  get shown(): boolean {
    return !this.host.hidden;
  }

  /** Keep showing the time, until told otherwise. */
  run(read: () => Time) {
    cancelAnimationFrame(this.frame);
    const tick = () => {
      this.write(read());
      this.frame = requestAnimationFrame(tick);
    };
    tick();
  }

  /** Show a time that stands still. */
  show(time: Time) {
    cancelAnimationFrame(this.frame);
    this.write(time);
  }

  hide() {
    cancelAnimationFrame(this.frame);
    this.host.hidden = true;
  }

  private write(time: Time) {
    const { done, left, share } = readTime(time);
    [done, left].forEach((text, i) => {
      if (this.texts[i].textContent !== text) this.texts[i].textContent = text;
    });
    this.host.style.setProperty('--done', String(share));
    this.host.hidden = false;
  }
}
