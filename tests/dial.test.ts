import { describe, expect, it } from 'vitest';
import { dragTo, stepFrom } from '../src/dial';

describe('the tempo wheel', () => {
  it('steps to the next multiple', () => {
    expect(stepFrom(100, true, 5, null)).toBe(105);
    expect(stepFrom(100, false, 5, null)).toBe(95);
    expect(stepFrom(62, true, 5, null)).toBe(65);
    expect(stepFrom(62, false, 5, null)).toBe(60);
  });

  it('stops at the original tempo on the way', () => {
    expect(stepFrom(60, true, 5, 62)).toBe(62);
    expect(stepFrom(62, true, 5, 62)).toBe(65);
    expect(stepFrom(65, false, 5, 62)).toBe(62);
    expect(stepFrom(62, false, 5, 62)).toBe(60);
    expect(stepFrom(95, true, 5, 100)).toBe(100);
  });

  it('catches at the original tempo when dragged near', () => {
    expect(dragTo(58.1, 5, 62)).toBe(62);
    expect(dragTo(65.9, 5, 62)).toBe(62);
    expect(dragTo(56, 5, 62)).toBe(55);
    expect(dragTo(58, 5, null)).toBe(60);
  });
});
