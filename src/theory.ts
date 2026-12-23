/** Written pitches, key signatures and their translation to MIDI numbers. */

export type Mode = 'major' | 'minor';

export interface Key {
  id: string;
  mode: Mode;
  /** Letter index of the tonic, C = 0 … B = 6. */
  tonicLetter: number;
  /** Signature: positive = number of sharps, negative = number of flats. */
  signature: number;
  /** Tonic spelled in ASCII, e.g. "F#" or "Bb". */
  tonic: string;
  /** Key name as VexFlow expects it, e.g. "F#m". */
  vexKey: string;
}

/**
 * A staff position: 7 × octave + letter index (C4 = 28). One step is one line
 * or space, regardless of the key signature.
 */
export type Position = number;

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const NATURAL_SEMITONES = [0, 2, 4, 5, 7, 9, 11];
/** Letter indices in the order sharps are added; flats are added in reverse. */
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6];

const mod7 = (n: number) => ((n % 7) + 7) % 7;

export const position = (letter: (typeof LETTERS)[number], octave: number): Position =>
  octave * 7 + LETTERS.indexOf(letter);

export const WRITTEN_LOW = position('A', 3);
export const WRITTEN_HIGH = position('A', 5);

/** Alteration (−1, 0, +1) the signature applies to a letter. */
export function alteration(signature: number, letter: number): number {
  const order = SHARP_ORDER.indexOf(letter);
  if (signature > 0) return order < signature ? 1 : 0;
  return 6 - order < -signature ? -1 : 0;
}

/** Sounding pitch of a staff position once the key signature is applied. */
export function toMidi(pos: Position, signature: number): number {
  const letter = mod7(pos);
  const octave = Math.floor(pos / 7);
  return 12 * (octave + 1) + NATURAL_SEMITONES[letter] + alteration(signature, letter);
}

/** VexFlow note key, without accidental: "f/4". */
export const toVexKey = (pos: Position) =>
  `${LETTERS[mod7(pos)].toLowerCase()}/${Math.floor(pos / 7)}`;

function makeKey(mode: Mode, signature: number): Key {
  // Each sharp moves the tonic up a fifth (4 letters); minor starts from A.
  const tonicLetter = mod7((mode === 'major' ? 0 : 5) + 4 * signature);
  const accidental = ['b', '', '#'][alteration(signature, tonicLetter) + 1];
  const tonic = LETTERS[tonicLetter] + accidental;
  return {
    id: `${tonic}-${mode}`,
    mode,
    tonicLetter,
    signature,
    tonic,
    vexKey: tonic + (mode === 'minor' ? 'm' : ''),
  };
}

const SIGNATURES = [0, 1, 2, 3, 4, 5, 6, 7, -1, -2, -3, -4, -5, -6, -7];

export const KEYS: readonly Key[] = (['major', 'minor'] as const).flatMap((mode) =>
  SIGNATURES.map((signature) => makeKey(mode, signature)),
);

export const keysOfMode = (mode: Mode) => KEYS.filter((k) => k.mode === mode);

export function keyById(id: string): Key {
  const key = KEYS.find((k) => k.id === id);
  if (!key) throw new Error(`Unknown key: ${id}`);
  return key;
}
