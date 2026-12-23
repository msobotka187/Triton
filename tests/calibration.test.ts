import { afterEach, describe, expect, it, vi } from 'vitest';
import { Calibrator, loadCalibration, saveCalibration } from '../src/calibration';
import type { Heard } from '../src/pitch';

const heard = (pitch: number): Heard => ({ midi: Math.round(pitch), pitch, tone: [1, 0, 0, 0], loudness: -40 });
const NOTES = [57, 58, 59, 60, 61, 62];

describe('calibrator', () => {
  it('learns a piano that is almost half a semitone flat', () => {
    const c = new Calibrator(NOTES);
    for (const n of NOTES) expect(c.hear(heard(n - 0.55))).toBe(true);
    expect(c.expected).toBeUndefined();
    expect(c.offset).toBeCloseTo(-0.55);
    expect(c.result?.keys.map((k) => k.midi)).toEqual(NOTES);
  });

  it('refuses the wrong key and keeps asking for the same one', () => {
    const c = new Calibrator(NOTES);
    expect(c.hear(heard(58))).toBe(false);
    expect(c.hear(heard(56.7))).toBe(true);
    // On this piano A♯3 sounds at 57.7, so 58.7 is the key above it.
    expect(c.hear(heard(58.7))).toBe(false);
    expect(c.expected).toBe(58);
    expect(c.hear(heard(57.65))).toBe(true);
  });

  it('allows skipping, but not nearly everything', () => {
    const c = new Calibrator(NOTES);
    c.skip();
    for (const n of NOTES.slice(1)) c.hear(heard(n));
    expect(c.result?.keys).toHaveLength(5);

    const few = new Calibrator(NOTES);
    NOTES.forEach(() => few.skip());
    expect(few.expected).toBeUndefined();
    expect(few.result).toBeNull();
  });
});

describe('stored calibration', () => {
  afterEach(() => vi.unstubAllGlobals());
  const store = (value: string | null) => {
    let kept = value;
    vi.stubGlobal('localStorage', { getItem: () => kept, setItem: (_: string, v: string) => (kept = v) });
  };

  it('comes back as it was saved', () => {
    store(null);
    expect(loadCalibration()).toBeUndefined();
    const calibration = { keys: NOTES.map((n) => heard(n)) };
    saveCalibration(calibration);
    expect(loadCalibration()).toEqual(calibration);
  });

  it('is ignored when damaged or when storage is off', () => {
    for (const bad of ['nonsense', '{}', '{"keys":[]}', '{"keys":[1,2,3,4,5]}']) {
      store(bad);
      expect(loadCalibration(), bad).toBeUndefined();
    }
    vi.stubGlobal('localStorage', undefined);
    expect(loadCalibration()).toBeUndefined();
    expect(() => saveCalibration({ keys: [] })).not.toThrow();
  });
});
