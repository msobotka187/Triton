import type { Exercise } from './exercises';
import { signLength } from './melodies';

/** When the metronome clicks, in quarter notes from the start of the exercise. */
export interface Pulse {
  /** From one click to the next. */
  beat: number;
  /** From one stressed click to the next, or 0 to stress none. */
  bar: number;
  /** Where the first full measure starts. */
  pickup: number;
}

type Meter = readonly [beats: number, unit: number];

/** From one click to the next, in quarter notes. 6/8 is felt in two, not six. */
export function beatOf([beats, unit]: Meter): number {
  return unit === 8 && beats > 3 && beats % 3 === 0 ? 1.5 : 4 / unit;
}

export function pulseOf({ meter, lines }: Pick<Exercise, 'meter' | 'lines'>): Pulse {
  if (!meter) return { beat: 1, bar: 0, pickup: 0 };
  const [beats, unit] = meter;
  const bar = (beats * 4) / unit;
  const first = lines[0][0].reduce((total, sign) => total + signLength(sign), 0);
  return { beat: beatOf(meter), bar, pickup: first < bar ? first : 0 };
}

/** The pulse at one place of a sheet. The clock runs at the opening tempo, so other tempos need shorter or longer beats. */
export function pulseAt(meter: Meter, tempo: number, opening: number): Pulse {
  const [beats, unit] = meter;
  return { beat: (beatOf(meter) * opening) / tempo, bar: (((beats * 4) / unit) * opening) / tempo, pickup: 0 };
}

/** From one start to the next when a piece goes round, in quarter notes. Its bars go on evenly, so a last one that is not full is waited out. */
export function roundOf({ bar }: Pick<Pulse, 'bar'>, end: number): number {
  return bar > 0 ? Math.ceil(end / bar - 0.001) * bar : end;
}

export interface Click {
  at: number;
  stressed: boolean;
}

/** The clicks from one point up to, not including, another. */
export function clicksBetween({ beat, bar, pickup }: Pulse, from: number, to: number): Click[] {
  const clicks: Click[] = [];
  for (let n = Math.ceil((from - pickup) / beat); pickup + n * beat < to; n++) {
    clicks.push({ at: pickup + n * beat, stressed: bar > 0 && (n * beat) % bar === 0 });
  }
  return clicks;
}
