/** A song or exercise in Basic, as what the ratings of a whole sheet go by. */
import type { Exercise } from './exercises';
import { signLength } from './melodies';
import { clicksBetween, pulseOf } from './metronome';
import { partsOf, type Parts } from './rating';

/** Where every bar starts, in quarter notes. Random notes are all in one. */
export function barsOf({ lines }: Pick<Exercise, 'lines'>): number[] {
  let at = 0;
  return lines.flat().map((bar) => {
    const start = at;
    at += bar.reduce((total, sign) => total + signLength(sign), 0);
    return start;
  });
}

/** Everything in it is melody. */
export function partsOfTune(exercise: Exercise, signature: number): Parts {
  const bars = barsOf(exercise).map((start, written) => ({ written, start }));
  const { start, length } = exercise.notes.at(-1)!;
  const moments = exercise.notes.map(({ midi, start, length }, i) => ({ start, notes: [{ ids: [String(i)], midi, start, length, volume: 1 }] }));
  const clicks = clicksBetween(pulseOf(exercise), 0, start + length);
  return partsOf(moments, () => true, { bars, clicks }, bars.map(() => signature));
}
