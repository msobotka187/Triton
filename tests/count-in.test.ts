import { expect, test } from 'vitest';
import { countInto } from '../src/count-in';

const places = (...args: Parameters<typeof countInto>) => countInto(...args).map(({ at, number }) => [at, number]);

test('counts one measure before a bar', () => {
  expect(countInto(4, [0, 4, 8], { beat: 1, bar: 4 })).toEqual([
    { at: 0, stressed: true, number: 1 },
    { at: 1, stressed: false, number: 2 },
    { at: 2, stressed: false, number: 3 },
    { at: 3, stressed: false, number: 4 },
  ]);
});

test('counts further within a bar, and before a pickup', () => {
  expect(places(6, [0, 4, 8], { beat: 1, bar: 4 })).toEqual([[0, 1], [1, 2], [2, 3], [3, 4], [4, 1], [5, 2]]);
  // One quarter note of three.
  expect(places(0, [0, 1, 4], { beat: 1, bar: 3 })).toEqual([[-5, 1], [-4, 2], [-3, 3], [-2, 1], [-1, 2]]);
});

test('counts four beats where there are no bars', () => {
  expect(places(0, [0], { beat: 1, bar: 4 })).toEqual([[-4, 1], [-3, 2], [-2, 3], [-1, 4]]);
});
