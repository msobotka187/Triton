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

  it('takes the score to the next song, and starting that one over keeps it', () => {
    const stats = new Stats();
    new Practice(notes(0, 'C', 'D'), stats).answer(60);
    stats.carry();
    const next = new Practice(notes(0, 'E', 'F'), stats);
    next.answer(64);
    expect(stats).toMatchObject({ correct: 2, total: 2, streak: 2 });
    next.answer(60);
    expect(stats).toMatchObject({ correct: 2, total: 3, streak: 0 });
    stats.reset();
    expect(stats).toMatchObject({ correct: 1, total: 1, streak: 1, percent: 100 });
    stats.clear();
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

describe('catching up', () => {
  const tune = notes(0, 'C', 'D', 'E', 'F', 'G', 'C'); // 60 62 64 65 67 60
  const play = (heard: [midi: number, time: number][]) => {
    const stats = new Stats();
    const p = new Practice(tune, stats);
    const missed = heard.map(([midi, time]) => {
      p.answer(midi, time);
      return p.catchUp();
    });
    return { p, stats, missed };
  };

  it('goes on after a note that was not heard, without scoring it', () => {
    const { p, stats, missed } = play([[60, 0], [64, 1], [65, 1.5]]);
    expect(missed).toEqual([null, null, [62]]);
    expect(p.index).toBe(4);
    expect(stats).toMatchObject({ correct: 3, total: 3, streak: 3 });
    expect(p.answer(67, 2)).toMatchObject({ correct: true });
  });

  it('needs three notes in order after two that were not heard', () => {
    const { p, stats, missed } = play([[60, 0], [65, 1.5], [67, 2], [60, 2.5]]);
    expect(missed).toEqual([null, null, null, [62, 64]]);
    expect(p.finished).toBe(true);
    expect(stats).toMatchObject({ correct: 4, total: 4, streak: 4 });
  });

  it('gets over a missed last note but one', () => {
    const { p, missed } = play([[60, 0], [62, 0.5], [64, 1], [65, 1.5], [60, 2.5]]);
    expect(missed.at(-1)).toEqual([67]);
    expect(p.finished).toBe(true);
  });

  it('stays for real mistakes', () => {
    // One wrong key, the right one, keys tried out, and the next notes but far apart.
    for (const heard of [[[60, 0], [64, 1]], [[60, 0], [64, 1], [62, 2]], [[60, 0], [64, 1], [63, 1.5], [65, 2]], [[60, 0], [64, 1], [65, 9]]]) {
      const { stats, missed } = play(heard as [number, number][]);
      expect(missed.every((m) => m === null)).toBe(true);
      expect(stats).toMatchObject({ correct: 1, total: 2 });
    }
  });

  it('listens for how the tune goes on after a possible miss', () => {
    const { p } = play([[60, 0], [64, 1]]);
    expect(p.awaited).toBe(65);
    p.answer(61, 1.5);
    expect(p.awaited).toBe(62);
  });
});
