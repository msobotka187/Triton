import type { Calibration, Heard } from './pitch';

/** How far off, in semitones, the first key may be. Further is taken for another key. */
const FIRST = 0.6;
/** How much the tuning may differ from one key to the next ones. */
const NEXT = 0.35;
/** Below this many keys there is too little to go by. */
export const FEWEST = 5;

/** Collects one strike of each key, in order. */
export class Calibrator {
  index = 0;
  private readonly keys: Heard[] = [];

  constructor(readonly notes: readonly number[]) {}

  /** The key to play now, or undefined once all are done. */
  get expected(): number | undefined {
    return this.notes[this.index];
  }

  /**
   * Take a strike. Returns false if it was not the expected key, going by how
   * far out of tune the piano has been so far.
   */
  hear(heard: Heard): boolean {
    if (this.expected === undefined) return false;
    const offset = heard.pitch - this.expected;
    const limit = this.keys.length ? NEXT : FIRST;
    if (Math.abs(offset - this.offset) > limit) return false;
    this.keys.push({ ...heard, midi: this.expected });
    this.index++;
    return true;
  }

  skip() {
    this.index++;
  }

  /** How sharp (+) or flat (−) the piano is, in semitones. */
  get offset(): number {
    const offsets = this.keys.map((k) => k.pitch - k.midi).sort((a, b) => a - b);
    return offsets.length ? offsets[offsets.length >> 1] : 0;
  }

  /** Null if too many keys were skipped. */
  get result(): Calibration | null {
    return this.keys.length >= FEWEST ? { keys: this.keys } : null;
  }
}

const STORE = 'piano-calibration';

/** Kept in this browser only, separately for each address the site is opened at. */
export function saveCalibration(calibration: Calibration) {
  try {
    localStorage.setItem(STORE, JSON.stringify(calibration));
  } catch {
    // Storage is off or full; the calibration then lasts until the page closes.
  }
}

export function loadCalibration(): Calibration | undefined {
  try {
    const { keys } = JSON.parse(localStorage.getItem(STORE) ?? '') as Calibration;
    const sound = keys.every(
      (k) => [k.midi, k.pitch, k.loudness, ...k.tone].every(Number.isFinite) && k.tone.length === 4,
    );
    return sound && keys.length >= FEWEST ? { keys } : undefined;
  } catch {
    return undefined;
  }
}
