import { expect, test } from 'vitest';
import { readTime } from '../src/clock';

test('writes the time played and the time left', () => {
  expect(readTime({ done: 0, whole: 180, quarter: 0.5 })).toEqual({ done: '0:00', left: '−1:30', share: 0 });
  expect(readTime({ done: 130, whole: 180, quarter: 0.5 })).toEqual({ done: '1:05', left: '−0:25', share: 130 / 180 });
  expect(readTime({ done: 180, whole: 180, quarter: 0.5 })).toEqual({ done: '1:30', left: '−0:00', share: 1 });
});

test('both times change in the same moment', () => {
  // 10.5 seconds in all.
  expect(readTime({ done: 0.9, whole: 10.5, quarter: 1 })).toMatchObject({ done: '0:00', left: '−0:11' });
  expect(readTime({ done: 1, whole: 10.5, quarter: 1 })).toMatchObject({ done: '0:01', left: '−0:10' });
});

test('stays within the piece', () => {
  expect(readTime({ done: -0.1, whole: 8, quarter: 1 })).toMatchObject({ done: '0:00', left: '−0:08', share: 0 });
  expect(readTime({ done: 9, whole: 8, quarter: 1 })).toMatchObject({ done: '0:08', left: '−0:00', share: 1 });
});
