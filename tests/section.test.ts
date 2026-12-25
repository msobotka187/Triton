import { expect, test } from 'vitest';
import { spanOf } from '../src/section';

/** Bars of four quarter notes, in the order they are played. */
const played = (...written: number[]) => ({ bars: written.map((bar, i) => ({ written: bar, start: i * 4 })), end: written.length * 4 });

test('a section lasts from its first bar to the end of its last one', () => {
  expect(spanOf(played(0, 1, 2, 3), [1, 2])).toEqual({ start: 4, end: 12 });
  expect(spanOf(played(0, 1, 2, 3), [3, 3])).toEqual({ start: 12, end: 16 });
  expect(spanOf(played(0, 1, 2, 3), [0, 3])).toEqual({ start: 0, end: 16 });
});

test('a section does not go through a repeat unless it has to', () => {
  // Bars 1 and 2 are repeated, so going on to bar 3 starts in the second round.
  expect(spanOf(played(0, 1, 0, 1, 2, 3), [1, 2])).toEqual({ start: 12, end: 20 });
  expect(spanOf(played(0, 1, 0, 1, 2, 3), [0, 1])).toEqual({ start: 0, end: 8 });
  // The first ending leads back to the start.
  expect(spanOf(played(0, 1, 0, 2, 3), [1, 2])).toEqual({ start: 4, end: 16 });
});

test('a bar that is never played does no harm', () => {
  expect(spanOf(played(0, 1, 3), [1, 2])).toEqual({ start: 4, end: 8 });
  expect(spanOf(played(0, 1), [2, 3])).toEqual({ start: 0, end: 8 });
});
