/** The part of a sheet that is repeated. */
import type { Score } from './score';

/** The first and the last written bar of it, counted from 0. */
export type Section = readonly [first: number, last: number];

/** Differences in time that are only rounding, in quarter notes. */
const NOTHING = 0.001;

export interface Span {
  start: number;
  end: number;
}

/**
 * When a section is played. Where the sheet has repeats of its own, a bar comes
 * more than once; the shortest way from the first bar to the last one counts.
 */
export function spanOf({ bars, end }: Pick<Score, 'bars' | 'end'>, [first, last]: Section): Span {
  let best: Span | null = null;
  bars.forEach((bar, i) => {
    if (bar.written !== first) return;
    const to = bars.findIndex((other, j) => j >= i && other.written === last);
    if (to < 0) return;
    const span = { start: bar.start, end: bars[to + 1]?.start ?? end };
    if (!best || span.end - span.start < best.end - best.start - NOTHING) best = span;
  });
  if (best) return best;
  // A sheet may leave out a bar altogether. Then take all bars there are in between.
  const inside = bars.flatMap(({ written }, i) => (written >= first && written <= last ? [i] : []));
  if (!inside.length) return { start: 0, end };
  return { start: bars[inside[0]].start, end: bars[inside.at(-1)! + 1]?.start ?? end };
}
