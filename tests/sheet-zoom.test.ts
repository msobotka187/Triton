import { describe, expect, it } from 'vitest';
import { nextSize, SIZES } from '../src/sheet-zoom';

describe('the size of the notes', () => {
  it('goes up and down in the same steps', () => {
    const up = [1];
    while (nextSize(up.at(-1)!, true) !== up.at(-1)) up.push(nextSize(up.at(-1)!, true));
    expect(up.at(-1)).toBe(SIZES.max);
    const down = [SIZES.max];
    while (down.at(-1)! > 1) down.push(nextSize(down.at(-1)!, false));
    expect(down.reverse()).toEqual(up);
  });

  it('stops at the smallest', () => {
    expect(nextSize(SIZES.min, false)).toBe(SIZES.min);
  });

  it('stops where there is no more room', () => {
    expect(nextSize(1.25, true, 1.3)).toBe(1.25);
    expect(nextSize(1.3, false, 1.3)).toBe(1.25);
    expect(nextSize(1, true, 1)).toBe(1);
  });
});
