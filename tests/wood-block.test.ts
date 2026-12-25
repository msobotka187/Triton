import { describe, expect, it } from 'vitest';
import { keysForMelody, melodyExercise } from '../src/exercises';
import { MELODIES } from '../src/melodies';
import { PitchDetector } from '../src/pitch';
import { woodBlock } from '../src/wood-block';

const RATE = 48000;

/** All that is recognised in some clicks while this key is asked for. */
function heardIn(click: Float32Array, asked: number | undefined): number[] {
  const sound = new Float32Array(RATE);
  for (const at of [4800, 28800]) click.forEach((value, i) => (sound[at + i] = value * 0.2));
  const detector = new PitchDetector(RATE);
  const heard: number[] = [];
  for (let i = 0; i + 256 <= sound.length; i += 256) {
    const note = detector.hear(sound.slice(i, i + 256), asked);
    if (note) heard.push(note.midi);
  }
  return heard;
}

describe('the click of the metronome', () => {
  it.each([1, 1.3])('starts at once, ends in silence and is never too loud (pitch × %s)', (higher) => {
    const click = woodBlock(RATE, higher);
    expect(click.length).toBe(3360);
    expect(Math.max(...click.map(Math.abs))).toBeLessThan(1);
    expect(Math.max(...click.slice(0, 96).map(Math.abs))).toBeGreaterThan(0.3);
    expect(Math.abs(click.at(-1)!)).toBeLessThan(0.001);
  });

  it('is not taken for any key a song in Basic asks for', () => {
    const keys = new Set<number | undefined>([undefined]);
    for (const melody of Object.values(MELODIES)) {
      for (const key of keysForMelody(melody)) {
        for (const [, midi] of JSON.stringify(melodyExercise(melody, key)).matchAll(/"midi":(\d+)/g)) keys.add(Number(midi));
      }
    }
    expect(keys.size).toBeGreaterThan(20);
    for (const higher of [1, 1.3]) {
      const click = woodBlock(RATE, higher);
      for (const key of keys) expect(heardIn(click, key), `asked for ${key}`).toEqual([]);
    }
  });
});
