import { describe, expect, it } from 'vitest';
import { keyAt, layKeys } from '../src/key-bar';

describe('the piano that scrolls the songs', () => {
  it('has the 52 white and 36 black keys of a full piano', () => {
    const keys = layKeys();
    expect(keys.filter(({ black }) => !black)).toHaveLength(52);
    expect(keys.filter(({ black }) => black)).toHaveLength(36);
    // A0 A#0 B0 C1 C#1 at the low end, C8 alone at the high one
    expect(keys.slice(0, 5).map(({ black }) => black)).toEqual([false, true, false, false, true]);
    expect(keys.at(-1)).toEqual({ black: false, from: 51, size: 1 });
  });
  it('holds the first key at the top of the page and the last at its end', () => {
    expect([keyAt(0), keyAt(0.5), keyAt(1)]).toEqual([0, 26, 51]);
    // Safari scrolls past both ends for a moment
    expect([keyAt(-0.1), keyAt(1.1)]).toEqual([0, 51]);
  });
});
