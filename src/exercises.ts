import { signLength, type Melody, type Meter, type Sign } from './melodies';
import {
  alteration,
  keysOfMode,
  position,
  toMidi,
  WRITTEN_HIGH,
  WRITTEN_LOW,
  type Key,
  type Position,
} from './theory';

/** One note to play. Tied noteheads count as a single note. */
export interface ExerciseNote {
  position: Position;
  midi: number;
  /** Start and length in quarter notes. Used for playback only, never judged. */
  start: number;
  length: number;
}

export interface WrittenSign extends Pick<Sign, 'duration' | 'dotted' | 'tied'> {
  /** Index into `notes`, or null for a rest. */
  note: number | null;
  /** Printed only for notes that depart from the key signature. */
  accidental: string | null;
}

export interface Exercise {
  notes: ExerciseNote[];
  /** What the staff shows: lines of measures. */
  lines: WrittenSign[][][];
  /** Null for random notes, which have no rhythm and so no bar lines. */
  meter: Meter | null;
}

export const RANDOM_LENGTH = 16;
/** The middle line of the treble staff. */
const STAFF_CENTRE = position('B', 4);

export function randomExercise(key: Key, random: () => number = Math.random): Exercise {
  const size = WRITTEN_HIGH - WRITTEN_LOW + 1;
  const notes: ExerciseNote[] = [];
  while (notes.length < RANDOM_LENGTH) {
    const pos = WRITTEN_LOW + Math.floor(random() * size);
    if (pos === notes.at(-1)?.position) continue;
    notes.push({ position: pos, midi: toMidi(pos, key.signature), start: notes.length, length: 1 });
  }
  const signs = notes.map((_, note): WrittenSign => ({
    note,
    accidental: null,
    duration: 'q',
    dotted: false,
    tied: false,
  }));
  return { notes, lines: [[signs]], meter: null };
}

/** The in-range octave for the tonic that sits the tune closest to the staff, if any. */
function chooseTonic(melody: Melody, key: Key): Position | undefined {
  const steps = melody.lines.flat(2).flatMap(({ step }) => step ?? []);
  const low = Math.min(...steps);
  const high = Math.max(...steps);

  let best: { tonic: Position; distance: number } | undefined;
  for (let octave = 2; octave <= 6; octave++) {
    const tonic = octave * 7 + key.tonicLetter;
    if (tonic + low < WRITTEN_LOW || tonic + high > WRITTEN_HIGH) continue;
    const distance = Math.abs(tonic + (low + high) / 2 - STAFF_CENTRE);
    if (!best || distance < best.distance) best = { tonic, distance };
  }
  return best?.tonic;
}

/** The scales a melody can be played in without leaving the staff range. */
export const keysForMelody = (melody: Melody): Key[] =>
  keysOfMode(melody.mode).filter((key) => chooseTonic(melody, key) !== undefined);

const ACCIDENTALS: Record<number, string> = { [-2]: 'bb', [-1]: 'b', 0: 'n', 1: '#', 2: '##' };

export function melodyExercise(melody: Melody, key: Key): Exercise {
  if (melody.mode !== key.mode) throw new Error(`${melody.title} needs a ${melody.mode} key`);
  const tonic = chooseTonic(melody, key);
  if (tonic === undefined) throw new Error(`${melody.title} does not fit the staff in ${key.id}`);
  const notes: ExerciseNote[] = [];
  let time = 0;
  let continues = false;
  /** Alterations in force in this measure, by staff position. */
  let inForce = new Map<Position, number>();

  const write = ({ step, alter, duration, dotted, tied }: Sign): WrittenSign => {
    let accidental: string | null = null;
    const length = signLength({ duration, dotted });
    if (step !== null) {
      const pos = tonic + step;
      if (continues) {
        notes[notes.length - 1].length += length;
      } else {
        notes.push({ position: pos, midi: toMidi(pos, key.signature) + alter, start: time, length });
        const signature = alteration(key.signature, pos % 7);
        if (signature + alter !== (inForce.get(pos) ?? signature)) {
          accidental = ACCIDENTALS[signature + alter];
          inForce.set(pos, signature + alter);
        }
      }
    }
    time += length;
    continues = tied;
    return { note: step === null ? null : notes.length - 1, accidental, duration, dotted, tied };
  };

  const lines = melody.lines.map((line) =>
    line.map((measure) => {
      inForce = new Map();
      return measure.map(write);
    }),
  );
  return { notes, lines, meter: melody.meter };
}
