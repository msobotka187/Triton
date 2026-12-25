import { describe, expect, it } from 'vitest';
import { beatOf, pulseAt, roundOf } from '../src/metronome';

describe('the metronome on a sheet', () => {
  it('clicks in the beat of the time signature', () => {
    expect([[4, 4], [3, 4], [2, 2], [3, 8], [5, 8], [6, 8], [9, 8]].map((meter) => beatOf(meter as [number, number]))).toEqual([1, 1, 2, 0.5, 0.5, 1.5, 1.5]);
  });

  it('stresses the first beat of each measure', () => {
    const clicks = ([[4, 4], [3, 4], [2, 2], [5, 8], [7, 8], [6, 8], [12, 8]] as [number, number][]).map((meter) => {
      const { bar, beat } = pulseAt(meter, 90, 70);
      return Math.round((bar / beat) * 1000) / 1000;
    });
    expect(clicks).toEqual([4, 3, 2, 5, 7, 2, 4]);
  });

  it('counts in the tempo of the place, while the clock keeps the opening one', () => {
    expect(pulseAt([3, 4], 60, 120)).toEqual({ beat: 2, bar: 6, pickup: 0 });
    expect(pulseAt([4, 4], 180, 120).beat).toBeCloseTo(2 / 3);
  });
});

describe('a song on repeat', () => {
  it('goes round in whole bars', () => {
    // Full bars, a pickup that the last bar makes up for, a last bar that is not full, and thirds that do not add up exactly.
    expect(roundOf({ bar: 4 }, 16)).toBe(16);
    expect(roundOf({ bar: 1.5 }, 0.5 + 8 * 1.5 + 1)).toBe(13.5);
    expect(roundOf({ bar: 4 }, 14)).toBe(16);
    expect(roundOf({ bar: 4 }, 16.0000001)).toBe(16);
  });

  it('starts right after the last note without a time signature', () => {
    expect(roundOf({ bar: 0 }, 7)).toBe(7);
  });
});
