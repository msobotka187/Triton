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

export function pulseOf({ meter, lines }: Pick<Exercise, 'meter' | 'lines'>): Pulse {
  if (!meter) return { beat: 1, bar: 0, pickup: 0 };
  const [beats, unit] = meter;
  const bar = (beats * 4) / unit;
  const first = lines[0][0].reduce((total, sign) => total + signLength(sign), 0);
  // 6/8 is felt in two, not six.
  const compound = unit === 8 && beats > 3 && beats % 3 === 0;
  return { beat: compound ? 1.5 : 4 / unit, bar, pickup: first < bar ? first : 0 };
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
