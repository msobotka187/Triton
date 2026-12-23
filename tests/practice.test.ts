import { describe, expect, it } from 'vitest';
import { Practice, Stats } from '../src/practice';
import { position, toMidi } from '../src/theory';

const notes = (signature: number, ...letters: ('C' | 'D' | 'E' | 'F' | 'G')[]) =>
  letters.map((l) => {
    const pos = position(l, 4);
    return { position: pos, midi: toMidi(pos, signature) };
  });

describe('stats', () => {
  it('counts correct first attempts and the streak', () => {
    const stats = new Stats();
    const p = new Practice(notes(0, 'C', 'D', 'E'), stats);
    for (const m of [60, 62, 64]) expect(p.answer(m)).toMatchObject({ correct: true });
    expect(stats).toMatchObject({ correct: 3, total: 3, streak: 3, percent: 100 });
    expect(p.finished).toBe(true);
  });

  it('counts a miss once, resets the streak and holds the note', () => {
    const stats = new Stats();
    const p = new Practice(notes(0, 'C', 'D', 'E'), stats);
    p.answer(60);
    expect(p.answer(61)).toEqual({ correct: false, expected: 62 });
    expect(p.index).toBe(1);
    p.answer(63);
    expect(stats).toMatchObject({ correct: 1, total: 2, streak: 0 });
    // Fixing the note moves on but earns nothing.
    expect(p.answer(62)).toMatchObject({ correct: true });
    expect(p.index).toBe(2);
    expect(stats).toMatchObject({ correct: 1, total: 2, streak: 0, percent: 50 });
    // The next note is a fresh first attempt.
    p.answer(64);
    expect(stats).toMatchObject({ correct: 2, total: 3, streak: 1, percent: 67 });
  });

  it('carries over between exercises until reset', () => {
    const stats = new Stats();
    new Practice(notes(0, 'C'), stats).answer(60);
    new Practice(notes(0, 'D'), stats).answer(62);
    expect(stats).toMatchObject({ correct: 2, total: 2, streak: 2 });
    stats.reset();
    expect(stats).toMatchObject({ correct: 0, total: 0, streak: 0, percent: null });
  });

  it('ignores answers after the last note', () => {
    const stats = new Stats();
    const p = new Practice(notes(0, 'C'), stats);
    p.answer(60);
    expect(p.answer(60)).toBeNull();
    expect(stats.total).toBe(1);
  });
});

describe('judging by pitch', () => {
  it('needs F♯ for a written F in G major', () => {
    expect(new Practice(notes(1, 'F'), new Stats()).answer(65)!.correct).toBe(false);
    expect(new Practice(notes(1, 'F'), new Stats()).answer(66)!.correct).toBe(true);
  });
  it('accepts the B key for a written C♭', () => {
    expect(new Practice(notes(-7, 'C'), new Stats()).answer(59)!.correct).toBe(true);
  });
  it('rejects the right note in the wrong octave', () => {
    expect(new Practice(notes(0, 'C'), new Stats()).answer(72)!.correct).toBe(false);
  });
});
