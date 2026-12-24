import { describe, expect, it } from 'vitest';
import { barAcross } from '../src/sheet-view';

/** Lines of bars, given by their widths. */
const sheet = (...lines: number[][]) =>
  lines.flatMap((widths, line) => {
    let left = 0;
    return widths.map((width) => ({ line, box: { left: (left += width) - width, width } }));
  });

describe('the bar above or below', () => {
  const bars = sheet([40, 30, 30], [25, 25, 25, 25], [50]);

  it('is at the same place across', () => {
    expect(barAcross(bars, 1, 1, 55)).toBe(5);
    expect(barAcross(bars, 5, -1, 55)).toBe(1);
  });

  it('is the nearest where the line is shorter', () => {
    expect(barAcross(bars, 6, 1, 90)).toBe(7);
  });

  it('is missing above the first line and below the last', () => {
    expect(barAcross(bars, 0, -1, 20)).toBeUndefined();
    expect(barAcross(bars, 7, 1, 20)).toBeUndefined();
  });
});
