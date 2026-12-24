import { describe, expect, it } from 'vitest';
import { KeyReader } from '../src/midi';

const struck = (...messages: number[][]) => {
  const reader = new KeyReader();
  return messages.flatMap((message) => {
    const change = reader.read(message);
    return change && 'midi' in change ? [change.midi] : [];
  });
};

const damped = (...messages: number[][]) => {
  const reader = new KeyReader();
  return messages.map((message) => {
    const change = reader.read(message);
    return change && 'damped' in change ? change.damped : [];
  });
};

describe('reading keys', () => {
  it('hears each strike, however the key is let go', () => {
    expect(struck([0x90, 60, 80], [0x80, 60, 64], [0x90, 60, 80], [0x90, 60, 0], [0x90, 60, 80])).toEqual([60, 60, 60]);
  });

  it('counts a key once when two voices are on', () => {
    expect(struck([0x90, 60, 80], [0x91, 60, 80], [0x80, 60, 0], [0x81, 60, 0], [0x90, 60, 80])).toEqual([60, 60]);
  });

  it('hears all keys of a chord', () => {
    expect(struck([0x90, 60, 80], [0x90, 64, 80], [0x90, 67, 80])).toEqual([60, 64, 67]);
  });

  it('skips the pedal, drums, and the clock', () => {
    expect(struck([0xfe], [0xf8], [0xb0, 64, 127], [0x99, 36, 100], [0xc0, 4], [0xe0, 0, 64])).toEqual([]);
  });

  it('tells how hard the key was struck', () => {
    expect(new KeyReader().read([0x90, 60, 127])).toEqual({ midi: 60, strength: 1 });
  });

  it('damps a key when it is let go', () => {
    expect(damped([0x90, 60, 80], [0x90, 64, 80], [0x80, 60, 0], [0x90, 64, 0])).toEqual([[], [], [60], [64]]);
  });

  it('damps a key once when two voices are on', () => {
    expect(damped([0x90, 60, 80], [0x91, 60, 80], [0x80, 60, 0], [0x81, 60, 0])).toEqual([[], [], [60], []]);
  });

  it('lets keys ring until the pedal is up, except those still held', () => {
    const [down, up] = [[0xb0, 64, 127], [0xb0, 64, 0]];
    expect(damped([0x90, 60, 80], [0x90, 64, 80], down, [0x80, 60, 0], up, [0x80, 64, 0])).toEqual([[], [], [], [], [60], [64]]);
    expect(damped(down, [0x90, 60, 80], [0x80, 60, 0], [0x90, 60, 80], up, [0x80, 60, 0])).toEqual([[], [], [], [], [], [60]]);
  });

  it('tells which keys are let go, even while the pedal lets them ring', () => {
    const reader = new KeyReader();
    for (const message of [[0xb0, 64, 127], [0x90, 60, 80]]) reader.read(message);
    expect(reader.read([0x80, 60, 0])).toEqual({ released: [60], damped: [] });
    expect(reader.read([0xb0, 64, 0])).toEqual({ released: [], damped: [60] });
  });

  it('lets go of everything on reset', () => {
    const reader = new KeyReader();
    for (const message of [[0xb0, 64, 127], [0x90, 60, 80], [0x80, 60, 0], [0x90, 64, 80]]) reader.read(message);
    expect(reader.reset()).toEqual({ released: [64], damped: [60, 64] });
    expect(reader.idle).toBe(true);
    expect(reader.reset()).toBeNull();
  });
});
