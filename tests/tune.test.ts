import { expect, test } from 'vitest';
import { keysForMelody, melodyExercise, randomExercise } from '../src/exercises';
import { MELODIES, melodyById } from '../src/melodies';
import { Performance, review } from '../src/perform';
import { keyById } from '../src/theory';
import { barsOf, partsOfTune } from '../src/tune';

test('every song that is played without a mistake is worth 100 %', () => {
  for (const melody of MELODIES.filter(({ lines }) => lines.length)) {
    const key = keysForMelody(melody)[0];
    const exercise = melodyExercise(melody, key);
    const performance = new Performance(exercise.notes.map(({ start, midi }) => ({ start, keys: [midi] })), 0);
    for (const { start, midi } of exercise.notes) performance.strike(midi, start, 0.5);
    performance.reach(Infinity, 1);
    expect(review(performance, partsOfTune(exercise, key.signature)).total, melody.id).toBe(100);
  }
});

test('bars start where they stand, also after a pickup', () => {
  const melody = melodyById('fur-elise')!;
  expect(barsOf(melodyExercise(melody, keysForMelody(melody)[0])).slice(0, 4)).toEqual([0, 0.5, 2, 3.5]);
  expect(barsOf(randomExercise(keyById('C-major')!))).toHaveLength(1);
});
