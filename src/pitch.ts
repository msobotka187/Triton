/**
 * Hears single piano notes. Feed it the latest stretch of sound many times a
 * second; it answers once for every key that is struck.
 *
 * Pitch comes from how well the sound matches a delayed copy of itself (the
 * McLeod method). A pitch only counts as a new note if its own level has just
 * risen, so a note that is still ringing is not heard twice.
 */

/** Samples needed per call. */
export const WINDOW = 4096;

/** A little beyond the on-screen piano, so a wrong octave is heard as such. */
const LOW = 45;
const HIGH = 93;

/** Quieter than this (RMS, full scale = 1) counts as silence. */
const SILENCE = 0.0006;
/** How closely the sound must repeat itself, from 0 to 1. */
const CLARITY = 0.88;
/**
 * How long the pitch must hold, in seconds. The note the player is asked for is
 * taken at once, so that a right answer feels immediate. Any other note would be
 * a mistake, so it needs more proof, and a sound unlike the calibrated piano,
 * such as a voice, or a key that was not calibrated, needs the most.
 */
const STEADY_EXPECTED = 0.012;
const STEADY_OTHER = 0.045;
const STEADY_UNLIKE = 0.12;
/** Within that time it may drift this much, in semitones. Voices slide; pianos do not. */
const DRIFT = 0.12;
/** Likeness, from 0 to 1, of a note's overtones to the calibrated ones. */
const ALIKE = 0.9;
/** A sound this much quieter than the calibrated key, in dB, is unlike it too. */
const QUIETER = 20;
/** A struck key gets this much louder, in dB, within `ATTACK` seconds. */
const RISE = 6;
const ATTACK = 0.25;
/**
 * A held note can swell by itself, as the strings of one key drift in and out of
 * step. So a key that was heard before only counts as struck again if the hammer
 * is heard as a click across all frequencies (`CLICK`, in dB) and most overtones
 * rise with it (`TOGETHER`, in dB), or if the note is
 * nearly as loud as it would still be from last time: within `FALL` dB, fading
 * by `FADING` dB a second.
 */
const CLICK = 6;
const TOGETHER = 3;
/** In fast repeats, at most `FAST` seconds apart, the last note has barely faded. Then this rise will do. */
const RISE_FAST = 3;
const FAST = 0.4;
const FALL = 4;
const FADING = 6;
/**
 * How far below the loudest frequency, in dB, a note may be with its overtones
 * and by its own frequency alone. Blends of ringing notes repeat at pitches that
 * nobody played; those lack one or the other.
 */
const QUIETEST_NOTE = 15;
const QUIETEST_BASE = 36;
/** Semitones up to the first overtones. Together they are steadier than one alone. */
const PARTIALS = [0, 12, 19, 24];

/** One struck note. */
export interface Heard {
  midi: number;
  /** Where it really sounds, in fractional MIDI numbers. */
  pitch: number;
  /** Strength of the note and its first overtones, adding up to 1 when squared. */
  tone: number[];
  /** In dB. */
  loudness: number;
}

/** What is known about one piano, in one room, through one microphone. */
export interface Calibration {
  /** One entry per key played, in rising order. */
  keys: Heard[];
}

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Levels at one moment, in dB. */
interface Moment {
  time: number;
  tones: number[];
  /** Every key with its overtones. */
  notes: number[];
  /** As `notes`, but falling no faster than a held note fades. */
  fading: number[];
  /** Typical level across all frequencies. Only noise and clicks raise it. */
  floor: number;
}

export class PitchDetector {
  private readonly tones = Array.from({ length: HIGH - LOW + 1 + 24 }, (_, i) => LOW + i);
  private readonly keys = this.tones.slice(0, HIGH - LOW + 1);
  private history: Moment[] = [];
  /** When each key was last reported; its level is compared from there on. */
  private readonly heardAt = new Map<number, number>();
  /** Where each key really sounds, in fractional MIDI numbers. */
  private readonly tuning: number[];
  private candidate: { low: number; high: number; since: number } | null = null;

  constructor(
    private readonly sampleRate: number,
    private readonly calibration?: Calibration,
  ) {
    const keys = calibration?.keys ?? [];
    // Keys that were not calibrated are as far out of tune as the nearest one that was.
    this.tuning = this.keys.map((midi) => {
      const [nearest] = keys.toSorted((a, b) => Math.abs(a.midi - midi) - Math.abs(b.midi - midi));
      return nearest ? midi + nearest.pitch - nearest.midi : midi;
    });
  }

  /** Forget the past, e.g. after sound that should be ignored. */
  reset() {
    this.history = [];
    this.heardAt.clear();
    this.candidate = null;
  }

  /**
   * `sound` is the latest `WINDOW` samples, `time` is in seconds. `expected` is
   * the note the player is asked for, if any.
   */
  hear(sound: Float32Array, time: number, expected?: number): Heard | null {
    const recent = sound.subarray(sound.length - WINDOW / 2);
    const powers = this.tones.map((tone, i) => {
      const tuned = i < this.keys.length ? this.tuning[i] : tone;
      return power(recent, frequency(tuned) / this.sampleRate);
    });
    const notes = this.keys.map((_, i) =>
      decibels(PARTIALS.reduce((sum, up) => sum + powers[i + up], 0)),
    );
    const last = this.history.at(-1);
    const fade = last ? FADING * (time - last.time) : 0;
    const fading = notes.map((value, i) => Math.max(value, (last?.fading[i] ?? -Infinity) - fade));
    const tones = powers.map(decibels);
    const floor = median(tones);
    this.history = this.history.filter((h) => h.time >= time - ATTACK);
    this.history.push({ time, tones, notes, fading, floor });

    const pitch = rms(recent) < SILENCE ? null : this.pitch(sound);
    if (pitch === null) {
      this.candidate = null;
      return null;
    }
    const low = Math.min(pitch, this.candidate?.low ?? pitch);
    const high = Math.max(pitch, this.candidate?.high ?? pitch);
    if (!this.candidate || high - low > DRIFT) {
      this.candidate = { low: pitch, high: pitch, since: time };
      return null;
    }
    this.candidate = { low, high, since: this.candidate.since };

    const middle = (low + high) / 2;
    const key = nearestIndex(this.tuning, middle);
    const midi = this.keys[key];
    if (Math.abs(this.tuning[key] - middle) > 0.6) return null;
    const tone = normalise(PARTIALS.map((up) => Math.sqrt(powers[key + up])));
    const known = this.calibration?.keys.find((k) => k.midi === midi);
    const alike =
      !this.calibration ||
      (known !== undefined &&
        likeness(known.tone, tone) >= ALIKE &&
        notes[key] >= known.loudness - QUIETER);
    const steady = !alike ? STEADY_UNLIKE : midi === expected ? STEADY_EXPECTED : STEADY_OTHER;
    if (time - this.candidate.since < steady) return null;

    if (!this.struck(key)) return null;
    const loudest = decibels(Math.max(...powers));
    if (notes[key] < loudest - QUIETEST_NOTE) return null;
    if (decibels(powers[key]) < loudest - QUIETEST_BASE) return null;
    this.heardAt.set(midi, time);
    return { midi, pitch: middle, tone, loudness: notes[key] };
  }

  /** Whether a key was struck just now, rather than still sounding from before. */
  private struck(key: number): boolean {
    const heardAt = this.heardAt.get(this.keys[key]);
    const attack = this.history.filter((h) => h.time > (heardAt ?? -Infinity));
    if (!attack.length) return false;
    const now = attack[attack.length - 1];
    const before = attack.reduce((a, b) => (b.notes[key] < a.notes[key] ? b : a));
    const rise = now.notes[key] - before.notes[key];
    if (heardAt === undefined) return rise >= RISE;
    if (rise >= RISE && now.notes[key] >= before.fading[key] - FALL) return true;

    // How far the floor climbed. One still falling from the last strike is no new click.
    let lowest = Infinity;
    let click = 0;
    for (const { floor } of attack) {
      lowest = Math.min(lowest, floor);
      click = Math.max(click, floor - lowest);
    }
    const needed = now.time - heardAt < FAST ? RISE_FAST : RISE;
    if (rise < needed || click < CLICK) return false;
    const risen = PARTIALS.filter(
      (up) => now.tones[key + up] - Math.min(...attack.map((h) => h.tones[key + up])) >= TOGETHER,
    );
    return risen.length >= 3;
  }

  /** The pitch in fractional MIDI numbers, or null if there is no clear one. */
  private pitch(sound: Float32Array): number | null {
    const longest = Math.ceil(this.sampleRate / frequency(LOW - 0.5));
    const shortest = Math.floor(this.sampleRate / frequency(HIGH + 0.5));
    const size = WINDOW / 2;
    const start = sound.length - size;

    const match = new Float32Array(longest + 2);
    let energy = 0;
    for (let i = start; i < sound.length; i++) energy += sound[i] ** 2;
    let shifted = energy; // energy of the copy, updated as it slides back
    for (let lag = 1; lag <= longest + 1; lag++) {
      shifted += sound[start - lag] ** 2 - sound[sound.length - lag] ** 2;
      if (lag < shortest - 1) continue;
      let product = 0;
      for (let i = start; i < sound.length; i++) product += sound[i] * sound[i - lag];
      match[lag] = (2 * product) / (energy + shifted || 1);
    }

    // The first peak close to the best one; later ones are multiples of the period.
    const peaks: number[] = [];
    for (let lag = shortest; lag <= longest; lag++) {
      if (match[lag] > match[lag - 1] && match[lag] >= match[lag + 1]) peaks.push(lag);
    }
    const best = Math.max(...peaks.map((lag) => match[lag]));
    if (best < CLARITY) return null;
    const lag = peaks.find((p) => match[p] >= best * 0.93)!;
    const [a, b, c] = [match[lag - 1], match[lag], match[lag + 1]];
    const period = lag + (a - c) / (2 * (a - 2 * b + c) || 1);
    return 69 + 12 * Math.log2(this.sampleRate / period / 440);
  }
}

const rms = (sound: Float32Array) =>
  Math.sqrt(sound.reduce((sum, value) => sum + value * value, 0) / sound.length);

const median = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1];

const nearestIndex = (values: number[], target: number) =>
  values.reduce((best, value, i) => (Math.abs(value - target) < Math.abs(values[best] - target) ? i : best), 0);

const normalise = (tone: number[]) => {
  const size = Math.hypot(...tone) || 1;
  return tone.map((value) => value / size);
};

const likeness = (a: number[], b: number[]) => a.reduce((sum, value, i) => sum + value * b[i], 0);

const decibels = (power: number) => 10 * Math.log10(power + 1e-10);

/** Hann window, against leaks between neighbouring keys. */
const FADE = Float32Array.from({ length: WINDOW / 2 }, (_, i) => 1 - Math.cos((4 * Math.PI * i) / WINDOW));

/** Power at one frequency, given in cycles per sample (Goertzel). Takes `WINDOW / 2` samples. */
function power(sound: Float32Array, cycles: number): number {
  const turn = 2 * Math.cos(2 * Math.PI * cycles);
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < sound.length; i++) {
    const s0 = sound[i] * FADE[i] + turn * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return (s1 * s1 + s2 * s2 - turn * s1 * s2) / (sound.length * sound.length);
}
