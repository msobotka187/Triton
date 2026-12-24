import type { Event } from './notation';

/** A time in a bar and where it is drawn. */
export type Mark = readonly [time: number, x: number];

/** Where a time falls between those that are known. */
export function xOf(time: number, marks: readonly Mark[]): number {
  const after = marks.findIndex(([at]) => at >= time);
  if (after < 0) return marks[marks.length - 1][1];
  const [at, x] = marks[after];
  if (at === time || !after) return x;
  const [before, left] = marks[after - 1];
  return left + ((time - before) / (at - before)) * (x - left);
}

/** Times and places in order, one for each time, never going back. */
export function marksOf(notes: readonly Mark[], start: Mark, end: Mark): Mark[] {
  const marks = [...notes].sort((a, b) => a[0] - b[0] || a[1] - b[1]).filter(([time], i, all) => time !== all[i - 1]?.[0]);
  if (marks[0]?.[0] !== start[0]) marks.unshift([start[0], Math.min(start[1], marks[0]?.[1] ?? Infinity)]);
  return [...marks.filter(([time, x]) => time < end[0] && x < end[1]), end];
}

/** The time that a click means: where a note begins, or a step into a rest. */
export function timeAt(x: number, events: readonly Event[], step: number, marks: readonly Mark[]): number {
  const times = events.flatMap(({ at, length, kind }) => {
    if (kind === 'notes' || length <= step) return length ? [at] : [];
    return Array.from({ length: Math.ceil(length / step) }, (_, i) => at + i * step);
  });
  const far = (time: number) => Math.abs(xOf(time, marks) - x);
  return times.reduce((best, time) => (far(time) < far(best) ? time : best), times[0] ?? 0);
}
