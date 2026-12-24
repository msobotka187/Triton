import { FEWEST } from './calibration';
import { SOURCES, type Source } from './inputs';
import type { Calibration } from './pitch';

/** What a piano looks like in the settings. */
export const KINDS = [
  'upright',
  'brownUpright',
  'grand',
  'whiteGrand',
  'harpsichord',
  'digital',
  'stage',
  'keyboard',
  'portable',
  'synthesizer',
] as const;
export type Kind = (typeof KINDS)[number];

export interface SavedPiano {
  id: string;
  /** Empty for the plain name of its kind. */
  name: string;
  kind: Kind;
  source: Source;
  /** For the source in use. */
  calibration?: Calibration;
  /** When it was calibrated, as an ISO date. */
  calibrated?: string;
  /** The same for the other source, through which the piano sounds different. */
  other?: Calibrated;
}

type Calibrated = Pick<SavedPiano, 'calibration' | 'calibrated'>;

const STORE = 'triton-pianos';
/** Where the only calibration was kept before there were several pianos. */
const OLD_STORE = 'piano-calibration';

/** Returns the calibration if it is complete, or undefined. */
export function validCalibration(value: unknown): Calibration | undefined {
  try {
    const { keys } = value as Calibration;
    const sound = keys.every(
      (k) => [k.midi, k.pitch, k.loudness, ...k.tone].every(Number.isFinite) && k.tone.length === 4,
    );
    return sound && keys.length >= FEWEST ? { keys } : undefined;
  } catch {
    return undefined;
  }
}

function validCalibrated(entry: Partial<Calibrated> | null | undefined): Calibrated {
  const calibration = validCalibration(entry?.calibration);
  const dated = calibration && !Number.isNaN(Date.parse(entry?.calibrated ?? ''));
  return { calibration, calibrated: dated ? entry?.calibrated : undefined };
}

/**
 * The player's pianos, each with its own calibration. Kept in this browser only,
 * separately for each address: a calibration also depends on the microphone.
 */
export class Pianos {
  private pianos: SavedPiano[] = [];
  private chosenId = '';

  constructor() {
    this.load();
    if (!this.pianos.length) {
      const calibration = validCalibration(read(OLD_STORE));
      this.pianos = [{ id: 'first', name: '', kind: 'upright', source: 'microphone', calibration }];
    }
    if (!this.pianos.some((p) => p.id === this.chosenId)) this.chosenId = this.pianos[0].id;
  }

  get list(): readonly SavedPiano[] {
    return this.pianos;
  }

  /** The one that is played now. */
  get chosen(): SavedPiano {
    return this.pianos.find((p) => p.id === this.chosenId)!;
  }

  choose(id: string) {
    if (!this.pianos.some((p) => p.id === id)) return;
    this.chosenId = id;
    this.save();
  }

  /** Add a piano and choose it. */
  add(name: string, kind: Kind, source: Source) {
    let number = this.pianos.length + 1;
    while (this.pianos.some((p) => p.id === `piano-${number}`)) number++;
    this.pianos.push({ id: `piano-${number}`, name: name.trim(), kind, source });
    this.choose(`piano-${number}`);
  }

  change(id: string, name: string, kind: Kind, source: Source) {
    const piano = this.pianos.find((p) => p.id === id);
    if (!piano) return;
    piano.name = name.trim();
    piano.kind = kind;
    if (piano.source !== source) {
      const { calibration, calibrated, other } = piano;
      Object.assign(piano, { source, calibration: other?.calibration, calibrated: other?.calibrated });
      piano.other = calibration && { calibration, calibrated };
    }
    this.save();
  }

  /** The last piano stays. */
  remove(id: string) {
    if (this.pianos.length < 2) return;
    this.pianos = this.pianos.filter((p) => p.id !== id);
    if (this.chosenId === id) this.chosenId = this.pianos[0].id;
    this.save();
  }

  /** Keep a new calibration of the chosen piano. */
  calibrate(calibration: Calibration) {
    Object.assign(this.chosen, { calibration, calibrated: new Date().toISOString() });
    this.save();
  }

  private load() {
    const stored = read(STORE) as { chosen?: unknown; pianos?: unknown } | null;
    if (!Array.isArray(stored?.pianos)) return;
    for (const entry of stored.pianos as Partial<SavedPiano>[]) {
      if (typeof entry?.id !== 'string' || this.pianos.some((p) => p.id === entry.id)) continue;
      const other = validCalibrated(entry.other);
      this.pianos.push({
        id: entry.id,
        name: typeof entry.name === 'string' ? entry.name : '',
        kind: KINDS.find((k) => k === entry.kind) ?? 'upright',
        source: SOURCES.find((s) => s === entry.source) ?? 'microphone',
        ...validCalibrated(entry),
        other: other.calibration && other,
      });
    }
    this.chosenId = String(stored.chosen);
  }

  private save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ chosen: this.chosenId, pianos: this.pianos }));
      // Ask the browser not to clear it when it needs room.
      void navigator.storage?.persist?.();
    } catch {
      // Storage is off or full; the pianos then last until the page closes.
    }
  }
}

function read(store: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(store) ?? 'null');
  } catch {
    return null;
  }
}
