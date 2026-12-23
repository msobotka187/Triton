import { confirms } from './network';

/**
 * Hears single piano notes. Feed it the sound without gaps; it answers once for
 * every key that is struck.
 *
 * It looks for what is *new* in the sound. Notes that ring on are predictable:
 * each of their frequencies carries on turning at the same pace. That
 * continuation is taken away, and only what is left over is matched with the
 * overtones of each key. So a held note is not heard again, however it swells,
 * and the next note is heard while the last one still rings.
 */

/** Samples looked at together, and how far apart those looks are. */
const SIZE = 2048;
const HOP = 256;

/** A little beyond the on-screen piano, so a wrong octave is heard as such. */
const LOW = 45;
const HIGH = 93;

/** Frequencies above this say little about the note. In Hz. */
const TOP = 6500;
/** Quieter than this (full scale = 1) counts as silence. */
const SILENCE = 0.0006;

/**
 * The old sound is continued from this many steps ago, and from one more; the better one counts.
 * A step is a few looks long, as over a shorter time the pace of a frequency shows less exactly.
 */
const BACK = 4;
const STEP = 2;
/** That must lie at least this long after the last strike, in seconds, or the strike itself would be taken away. */
const SETTLED = 0.035;

/** Overtones used per key. */
const OVERTONES = 10;
/** Stiff strings sound their overtones slightly sharp. */
const STIFFNESS = 3e-4;
/** How fast overtones may weaken, from dull to bright. The best fit counts. */
const SLOPES = [0.3, 0.8, 1.5];
/** Evens out strong and weak overtones, which differ from piano to piano. */
const EVEN_OUT = 0.6;
/** How far off an overtone may be: the larger of this many Hz and this share of its frequency. */
const OFF_HZ = 14;
const OFF_SHARE = 0.03;
/** Peaks below this share of the strongest, or this many times the typical level, are noise. */
const FAINT = 0.012;
const NOISE = 3;

/** While the piano is being calibrated, keys may also be this far out of tune, in semitones. */
const DETUNED = [0, -0.33, 0.33];

/** Lowest fit, from 0 to 1, that says anything about the note. */
const FIT = 0.55;
/** The network also considers worse ones. */
const FIT_HINT = 0.4;
/** No key is struck twice within this time, in seconds. */
const ONE_STRIKE = 0.08;
/**
 * Every look at the sound within `RECENT` seconds adds half its fit beyond `FIT_BASE`
 * as evidence. The note the player is asked for needs little, so that a right
 * answer feels immediate. Any other would be a mistake, so it needs more, and a
 * sound unlike the calibrated piano, such as a voice, needs the most.
 */
const RECENT = 0.1;
const FIT_BASE = 0.5;
const ENOUGH_EXPECTED = 0.3;
const ENOUGH_OTHER = 1;
const ENOUGH_UNLIKE = 1.6;
/**
 * Within that time the pitch may vary this much, in semitones. Voices slide; pianos
 * do not. But the last note, fading a semitone away, makes a new one seem to waver.
 * So more is allowed for the note asked for, and while calibrating.
 */
const SPREAD = 0.08;
const SPREAD_WIDE = 0.25;
/** And this far it may move from the first half of that time to the second. */
const SLIDE = 0.1;
/** Likeness, from 0 to 1, of a note's overtones to the calibrated ones. */
const ALIKE = 0.8;
/** A sound this much quieter than the calibrated key, in dB, is unlike it too. */
const QUIETER = 25;

/**
 * A note an octave too high fits nearly as well. The lower one is right if its fit
 * is at most `OCTAVE_FIT` worse and this share of it lies in overtones that the upper one lacks.
 */
const OCTAVE_FIT = 0.15;
const OCTAVE_SHARE = 0.15;

/** Seconds a note may ring on. */
const RINGS = 12;
/** Semitones from a ringing note to those it could be mistaken for. */
const RELATED = [-12, 0, 12, 19, 24, 28, 31, 34, 36];
/** The hammer is heard as a click across all frequencies. In dB. */
const CLICK = 5;
/** With less of a click than this, a ringing note may only have swollen. */
const SWELL = 3;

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
/** By overtone, the key itself being number 1. */
const STRETCH = Array.from({ length: OVERTONES + 1 }, (_, n) => Math.sqrt(1 + STIFFNESS * n * n));
/** For each slope, the strength of each overtone, and of that many together. */
const MODELS = SLOPES.map((slope) => {
  const size = Array.from({ length: OVERTONES + 1 }, (_, n) => (n ? n ** -slope : 0));
  return { size, total: size.map((_, n) => Math.hypot(...size.slice(0, n + 1))) };
});

/** Amplitude and phase at each frequency. */
interface Spectrum {
  size: Float32Array;
  re: Float32Array;
  im: Float32Array;
}

/** One look at the sound. */
interface Look extends Spectrum {
  time: number;
  /** All frequencies together. */
  total: number;
  /** Typical level across all frequencies, in dB. Only noise and clicks raise it. */
  floor: number;
  /** Level of every key with its first overtones, in dB. */
  levels: number[];
}

/** What one look says about the note. */
interface Evidence {
  time: number;
  key: number;
  weight: number;
  pitch: number;
}

/** What is new in the sound, and the key that explains it best. */
interface Guess {
  key: number;
  pitch: number;
  fit: number;
  /** Share of the whole sound that is new. */
  share: number;
  /** How much better the key an octave lower fits, and the best of all others. */
  lower: number;
  second: number;
  /** Share of the fit that lies in overtones which the key an octave higher lacks. */
  odd: number;
}

export class PitchDetector {
  private readonly keys = Array.from({ length: HIGH - LOW + 1 }, (_, i) => LOW + i);
  /** Where each key really sounds, in fractional MIDI numbers. */
  private readonly tuning: number[];
  /** The same in Hz. */
  private readonly pitches: number[];
  private readonly bins: number;
  /** The latest samples, `filled` of them real, `fresh` of them not looked at yet. */
  private readonly sound = new Float32Array(SIZE);
  private filled = 0;
  private fresh = 0;
  private samples = 0;
  private looks: Look[] = [];
  /** Loudest total lately, fading by about 1 dB a second. */
  private loudest = 0;
  private ringing: { midi: number; since: number }[] = [];
  private evidence: Evidence[] = [];
  /** The same for the network, also from looks that do not count for the rules. */
  private hints: Evidence[] = [];
  /** What the network heard last. */
  private early: { midi: number; time: number } | null = null;

  constructor(
    private readonly sampleRate: number,
    private readonly calibration?: Calibration,
    /** Whether to expect any tuning, at the price of more mistakes. For calibrating. */
    private readonly anyTuning = false,
  ) {
    this.bins = Math.ceil((TOP / sampleRate) * SIZE);
    const keys = calibration?.keys ?? [];
    // One strike tells the tuning only roughly, so take the middle of the nearest keys.
    this.tuning = this.keys.map((midi) => {
      const near = keys.toSorted((a, b) => Math.abs(a.midi - midi) - Math.abs(b.midi - midi)).slice(0, 7);
      return near.length ? midi + median(Float32Array.from(near, (k) => k.pitch - k.midi)) : midi;
    });
    this.pitches = this.tuning.map(frequency);
  }

  /** Seconds of sound needed after a reset before the first note can be heard. */
  get warmUp(): number {
    return (SIZE + (BACK + 2) * STEP * HOP) / this.sampleRate;
  }

  /** Forget the past, e.g. when some sound is left out. */
  reset() {
    this.filled = this.fresh = this.loudest = 0;
    this.looks = [];
    this.ringing = [];
    this.evidence = [];
    this.hints = [];
    this.early = null;
  }

  /**
   * `sound` continues where the last call ended. `expected` is the note the
   * player is asked for, if any. At most one note is reported per call, so pass
   * no more than a few hundredths of a second at a time.
   */
  hear(sound: Float32Array, expected?: number): Heard | null {
    let heard: Heard | null = null;
    for (let from = 0; from < sound.length; ) {
      const part = sound.subarray(from, from + HOP - this.fresh);
      this.sound.copyWithin(0, part.length);
      this.sound.set(part, SIZE - part.length);
      from += part.length;
      this.samples += part.length;
      this.fresh += part.length;
      this.filled = Math.min(SIZE, this.filled + part.length);
      if (this.fresh < HOP) break;
      this.fresh = 0;
      if (this.filled === SIZE) heard = this.look(expected) ?? heard;
    }
    return heard;
  }

  private look(expected?: number): Heard | null {
    const time = this.samples / this.sampleRate;
    const now = this.measure(time);
    this.looks.push(now);
    if (this.looks.length > 32) this.looks.shift();
    this.loudest = Math.max(this.loudest * 0.9994, now.total);
    if (now.total < SILENCE) return null;

    this.ringing = this.ringing.filter((r) => time - r.since < RINGS);
    const fresh = this.whatIsNew(now);
    const guess = fresh && this.explain(fresh, now);
    if (!guess) return null;
    // The network may be so quick that the rules would hear the rest of the same strike.
    const { early } = this;
    if (early && this.keys[guess.key] === early.midi && time - early.time < ONE_STRIKE) return null;
    return this.byRules(guess, fresh, now, expected) ?? this.byNetwork(guess, fresh, now, expected);
  }

  /** Any note, once the evidence is good enough. */
  private byRules(guess: Guess, fresh: Float32Array, now: Look, expected?: number): Heard | null {
    if (guess.fit < FIT || !this.struck(guess, now)) return null;
    const { time } = now;
    const { key } = guess;
    this.evidence = this.evidence.filter((e) => time - e.time < RECENT);
    this.evidence.push({ time, key, weight: (guess.fit - FIT_BASE) / 2, pitch: guess.pitch });
    // Between two keys, looks may disagree on the key but not on the pitch.
    const same = (e: { key: number; pitch: number }) =>
      e.key === key || (this.anyTuning && Math.abs(e.pitch - guess.pitch) < 0.3);
    const mine = this.evidence.filter(same);
    const weight = sum(mine.map((e) => e.weight));
    const others = this.keys.map((_, k) =>
      sum(this.evidence.filter((e) => e.key === k && !same(e)).map((e) => e.weight)),
    );
    const pitch = sum(mine.map((e) => e.weight * e.pitch)) / weight;
    const spread = Math.sqrt(sum(mine.map((e) => e.weight * (e.pitch - pitch) ** 2)) / weight);

    const midi = this.keys[key];
    const tone = this.tone(fresh, key);
    const enough = !this.alike(midi, tone, now.levels[key])
      ? ENOUGH_UNLIKE
      : midi === expected && !this.swelling(midi, now)
        ? ENOUGH_EXPECTED
        : ENOUGH_OTHER;
    if (weight < enough || weight < Math.max(...others)) return null;
    const steady = spread <= (this.anyTuning || midi === expected ? SPREAD_WIDE : SPREAD);
    const half = mine.length >> 1;
    const slide = middle(mine.slice(half)) - middle(mine.slice(0, half));
    if (!steady || (midi !== expected && !this.anyTuning && Math.abs(slide) > SLIDE) || Math.abs(pitch - this.tuning[key]) > 0.6) return null;

    // It was struck when the first evidence came. By now the next key may be down already.
    return this.report({ midi, pitch, tone, loudness: now.levels[key] }, mine[0].time);
  }

  private report(heard: Heard, since: number): Heard {
    this.evidence = [];
    this.hints = [];
    this.ringing = [...this.ringing.filter((r) => r.midi !== heard.midi), { midi: heard.midi, since }].slice(-4);
    return heard;
  }

  /** Only the note asked for, but often sooner, and also where it is too faint or blurred for the rules. */
  private byNetwork(guess: Guess, fresh: Float32Array, now: Look, expected?: number): Heard | null {
    if (guess.fit < FIT_HINT) return null;
    const { time } = now;
    const { key } = guess;
    const midi = this.keys[key];
    this.hints = this.hints.filter((e) => time - e.time < RECENT);
    this.hints.push({ time, key, weight: Math.max(0.01, guess.fit - FIT_BASE) / 2, pitch: guess.pitch });
    if (midi !== expected) return null;

    const mine = this.hints.filter((e) => e.key === key);
    const weight = sum(mine.map((e) => e.weight));
    const others = this.keys.map((_, k) => (k === key ? 0 : sum(this.hints.filter((e) => e.key === k).map((e) => e.weight))));
    const pitch = sum(mine.map((e) => e.weight * e.pitch)) / weight;
    const off = pitch - this.tuning[key];
    if (Math.abs(off) > 0.6) return null;
    const spread = Math.sqrt(sum(mine.map((e) => e.weight * (e.pitch - pitch) ** 2)) / weight);
    const half = mine.length >> 1;
    const slide = half ? middle(mine.slice(half)) - middle(mine.slice(0, half)) : 0;

    const last = Math.max(-1, ...this.ringing.map((r) => r.since));
    const lowest = (from: number, value: (look: Look) => number) =>
      Math.min(value(now), ...this.looks.filter((l) => l.time > from).map(value));
    const floor = (look: Look) => look.floor;
    const rise = now.levels[key] - lowest(Math.max(last + 0.03, time - 0.15), (l) => l.levels[key]);
    const click = now.floor - lowest(Math.max(last + 0.02, time - 0.1), floor);
    const knock = now.floor - lowest(time - 0.1, floor);

    // How lately a key was struck: 1 for just now, 0 for never.
    const ago = (since: number | undefined, fade = 0.4) =>
      since === undefined || since < 0 ? 0 : Math.exp((since - time) / fade);
    const latest = (steps: number[]) => {
      const near = this.ringing.filter((r) => steps.includes(midi - r.midi));
      return near.length ? Math.max(...near.map((r) => r.since)) : undefined;
    };
    const same = this.ringing.find((r) => r.midi === midi);
    const related = latest(RELATED.filter((step) => step !== 0));
    const semitone = latest([-1, 1]);
    const tone = this.tone(fresh, key);
    const known = this.nearest(midi);
    const yes = (value: unknown) => (value ? 1 : 0);

    const facts = [
      guess.fit,
      guess.share,
      clamp(rise, 0, 25) / 10,
      clamp(click, 0, 25) / 10,
      clamp(knock, 0, 25) / 10,
      clamp(20 * Math.log10((guess.share * now.total) / this.loudest), -50, 0) / 20,
      clamp(20 * Math.log10(now.total), -65, 0) / 20,
      weight,
      Math.max(...others),
      mine.length / 10,
      Math.min(spread, 0.4) * 5,
      clamp(slide, -0.6, 0.6) * 3,
      off * 3,
      Math.abs(off) * 3,
      yes(same),
      ago(same?.since),
      yes(same && same === this.ringing.at(-1)),
      yes(related !== undefined),
      ago(related),
      yes(semitone !== undefined),
      ago(semitone),
      ago(latest([-2, 2])),
      ago(last, 0.1),
      guess.lower,
      guess.second,
      guess.odd,
      known ? likeness(known.tone, tone) : 1,
      yes(known),
      known ? clamp(now.levels[key] - known.loudness, -40, 20) / 20 : 0,
      (time - mine[0].time) * 10,
      (now.floor + 80) / 20,
      (midi - 69) / 12,
    ];
    if (!confirms(facts)) return null;
    this.early = { midi, time };
    return this.report({ midi, pitch, tone, loudness: now.levels[key] }, time);
  }

  private measure(time: number): Look {
    const spectrum = transform(this.sound, this.bins);
    const { size } = spectrum;
    const from = Math.round((300 / this.sampleRate) * SIZE);
    const levels = this.keys.map((_, key) => decibels(sum([1, 2, 3, 4].map((n) => this.power(size, key, n)))));
    return {
      ...spectrum,
      time,
      total: Math.sqrt(size.reduce((all, a) => all + a * a, 0)),
      floor: 20 * Math.log10(median(size.subarray(from)) + 1e-7),
      levels,
    };
  }

  /** Power of one overtone of a key. The key itself is number 1. */
  private power(size: Float32Array, key: number, overtone: number): number {
    const bin = Math.round((overtone * this.pitches[key] * SIZE) / this.sampleRate);
    // The highest keys have overtones beyond what is looked at.
    if (bin + 1 >= size.length) return 0;
    // A steady tone spreads over three bins, which add up to 1.5 times its power.
    return (size[bin - 1] ** 2 + size[bin] ** 2 + size[bin + 1] ** 2) / 6;
  }

  private tone(fresh: Float32Array, key: number): number[] {
    const tone = [1, 2, 3, 4].map((n) => Math.sqrt(this.power(fresh, key, n)));
    const total = Math.hypot(...tone) || 1;
    return tone.map((value) => value / total);
  }

  private alike(midi: number, tone: number[], level: number): boolean {
    if (!this.calibration) return true;
    // Neighbouring keys sound much the same, should one have been skipped.
    const known = this.nearest(midi);
    if (!known || Math.abs(known.midi - midi) > 2) return false;
    return likeness(known.tone, tone) >= ALIKE && level >= known.loudness - QUIETER;
  }

  /** The calibrated key closest to this one. */
  private nearest(midi: number): Heard | undefined {
    return this.calibration?.keys.toSorted((a, b) => Math.abs(a.midi - midi) - Math.abs(b.midi - midi))[0];
  }

  /** The sound without everything that merely rings on. Null if there is nothing to compare with. */
  private whatIsNew(now: Look): Float32Array | null {
    const since = Math.max(-1, ...this.ringing.map((r) => r.since)) + SETTLED;
    let fresh: Float32Array | null = null;
    for (const back of [BACK, BACK + 1]) {
      const then = this.looks.at(-1 - back * STEP);
      const before = this.looks.at(-1 - (back + 1) * STEP);
      if (!then || !before || before.time < since) continue;
      const left = subtract(now, then, before, back);
      fresh = fresh ? fresh.map((value, i) => Math.min(value, left[i])) : left;
    }
    return fresh;
  }

  private explain(fresh: Float32Array, now: Look): Guess | null {
    const share = Math.sqrt(fresh.reduce((all, a) => all + a * a, 0)) / now.total;
    const peaks = findPeaks(fresh).map(({ bin, size }) => ({
      hz: (bin * this.sampleRate) / SIZE,
      size: size ** EVEN_OUT,
    }));
    const all = Math.hypot(...peaks.map((p) => p.size));
    if (!all) return null;

    const fits = this.tuning.map((tuned) =>
      (this.anyTuning ? DETUNED : [0]).map((off) => this.fit(tuned + off, peaks, all)).reduce((a, b) => (b.fit > a.fit ? b : a)),
    );
    let key = fits.reduce((best, { fit }, i) => (fit > fits[best].fit ? i : best), 0);
    const lower = fits[key - 12];
    // Easier still if the lower one was just heard: a strike does not change its octave.
    const hinted = this.evidence.some((e) => e.key === key - 12 && now.time - e.time < RECENT);
    const [worse, least] = hinted ? [0.3, 0.05] : [OCTAVE_FIT, OCTAVE_SHARE];
    if (lower && lower.fit > fits[key].fit - worse && lower.odd > least) key -= 12;
    const { fit, pitch, odd } = fits[key];
    const lowerFit = (fits[key - 12]?.fit ?? 0) - fit;
    const second = Math.max(...fits.map((f, i) => (i === key ? 0 : f.fit))) - fit;
    if (this.anyTuning && Math.abs(pitch - this.tuning[key]) > 0.5) {
      const near = key + Math.sign(pitch - this.tuning[key]);
      if (near in this.tuning && Math.abs(pitch - this.tuning[near]) < Math.abs(pitch - this.tuning[key])) key = near;
    }
    return Math.abs(pitch - this.tuning[key]) > 0.6 ? null : { key, pitch, fit, share, lower: lowerFit, second, odd };
  }

  /** How well a note at this pitch would explain the peaks, which are in rising order. */
  private fit(tuned: number, peaks: { hz: number; size: number }[], all: number) {
    const base = frequency(tuned);
    const count = Math.min(OVERTONES, Math.floor(6000 / base));
    let pitch = 0;
    let weight = 0;
    let odd = 0;
    let even = 0;
    let first = 0;
    const matches = [0, 0, 0];
    for (let n = 1; n <= count; n++) {
      const wanted = n * base * STRETCH[n];
      const limit = Math.max(OFF_HZ, wanted * OFF_SHARE);
      let size = 0;
      let hz = 0;
      while (first < peaks.length && peaks[first].hz <= wanted - limit) first++;
      for (let i = first; i < peaks.length && peaks[i].hz < wanted + limit; i++) {
        const peak = peaks[i];
        const off = Math.abs(peak.hz - wanted) / limit;
        const worth = off < 1 ? peak.size * (1 - 0.5 * off * off) : 0;
        if (worth > size) {
          size = worth;
          hz = peak.hz;
        }
      }
      for (let i = 0; i < MODELS.length; i++) matches[i] += size * MODELS[i].size[n];
      if (n % 2) odd += size * size;
      else even += size * size;
      if (n <= 5 && size > all * 0.1) {
        // Higher overtones tell the pitch more exactly.
        pitch += size * n * (69 + 12 * Math.log2(hz / n / STRETCH[n] / 440));
        weight += size * n;
      }
    }
    const fit = Math.max(...matches.map((match, i) => match / (MODELS[i].total[count] * all)));
    return { fit, pitch: weight ? pitch / weight : tuned, odd: odd / (odd + even || 1) };
  }

  /** Whether this may just be a ringing note next to it that swells: nothing was heard to strike. */
  private swelling(midi: number, now: Look): boolean {
    const floors = this.looks.filter((l) => l.time > now.time - 0.1).map((l) => l.floor);
    return now.floor - Math.min(...floors) < SWELL && this.ringing.some((r) => Math.abs(r.midi - midi) === 1);
  }

  /** Whether something new is clear enough to be a struck key, given what still rings. */
  private struck({ key, share }: Guess, now: Look): boolean {
    const midi = this.keys[key];
    const last = Math.max(-1, ...this.ringing.map((r) => r.since));
    const recent = this.looks.filter((l) => l.time > last + 0.03 && l.time > now.time - 0.15);
    const rise = now.levels[key] - Math.min(...recent.map((l) => l.levels[key]));
    const floors = this.looks.filter((l) => l.time > Math.max(now.time - 0.1, last + 0.02)).map((l) => l.floor);
    const click = now.floor - Math.min(...floors);
    const level = 20 * Math.log10((share * now.total) / this.loudest);

    const same = this.ringing.find((r) => r.midi === midi);
    if (same) {
      if (level < -26 || share < 0.25) return false;
      // An echo may swell too, but it is faint and has no click.
      if (rise >= 5 && share >= 0.7 && (level >= -15 || click >= SWELL)) return true;
      // After another note, a neighbouring one may hide the rise.
      if (same !== this.ringing.at(-1) && share >= 0.7) return true;
      // In fast repeats the last note has barely faded, so it rises less.
      const fast = now.time - same.since < 0.4;
      return fast ? rise >= 3 && click >= CLICK : rise >= 6 && click >= CLICK + 3;
    }
    if (this.ringing.some((r) => RELATED.includes(midi - r.midi))) {
      return level >= -26 && rise >= 4 && share >= (click >= CLICK ? 0.45 : 0.6);
    }
    // A semitone above the last note, that one's fading hides the rise.
    return level >= -40 && share >= (rise >= 2 ? 0.4 : 0.55);
  }
}

/** Takes away the old sound, continued `steps` steps on from `then`, and gives the size of what is left. */
function subtract(now: Spectrum, then: Spectrum, before: Spectrum, steps: number): Float32Array {
  const left = new Float32Array(now.size.length);
  for (let i = 0; i < left.length; i++) {
    // How far this frequency turns in one step.
    const scale = then.size[i] * before.size[i] + 1e-12;
    const turnRe = (then.re[i] * before.re[i] + then.im[i] * before.im[i]) / scale;
    const turnIm = (then.im[i] * before.re[i] - then.re[i] * before.im[i]) / scale;
    let re = then.re[i];
    let im = then.im[i];
    for (let step = 0; step < steps; step++) {
      const turned = re * turnRe - im * turnIm;
      im = re * turnIm + im * turnRe;
      re = turned;
    }
    // It may have faded meanwhile, but not grown.
    const match = (now.re[i] * re + now.im[i] * im) / (re * re + im * im + 1e-14);
    const kept = Math.min(1, Math.max(0, match));
    const [restRe, restIm] = [now.re[i] - kept * re, now.im[i] - kept * im];
    left[i] = Math.min(now.size[i] * 1.2, Math.sqrt(restRe * restRe + restIm * restIm));
  }
  return left;
}

/** Peaks that stand out, at fractional bins. */
function findPeaks(sizes: Float32Array): { bin: number; size: number }[] {
  const least = Math.max(FAINT * sizes.reduce((a, b) => Math.max(a, b), 0), NOISE * median(sizes));
  const peaks = [];
  for (let i = 3; i < sizes.length - 1; i++) {
    if (sizes[i] <= least || sizes[i] <= sizes[i - 1] || sizes[i] < sizes[i + 1]) continue;
    const [a, b, c] = [sizes[i - 1], sizes[i], sizes[i + 1]].map((size) => Math.log(size + 1e-9));
    const shift = (a - c) / (2 * (a - 2 * b + c) || 1);
    peaks.push({ bin: i + Math.min(0.5, Math.max(-0.5, shift)), size: sizes[i] });
  }
  return peaks;
}

/** Hann window, against leaks between neighbouring frequencies. */
const FADE = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
const HALF = SIZE / 2;
const COS = Float64Array.from({ length: HALF }, (_, i) => Math.cos((2 * Math.PI * i) / SIZE));
const SIN = Float64Array.from({ length: HALF }, (_, i) => -Math.sin((2 * Math.PI * i) / SIZE));
/** Each index with its bits in reverse order. */
const SHUFFLE = Uint16Array.from({ length: HALF }, (_, i) => {
  let reversed = 0;
  for (let bit = 1; bit < HALF; bit <<= 1) reversed = (reversed << 1) | (i & bit ? 1 : 0);
  return reversed;
});
const workRe = new Float64Array(HALF);
const workIm = new Float64Array(HALF);

/**
 * Fast Fourier transform of `SIZE` samples, scaled so that a steady tone has its
 * own amplitude. Even and odd samples go through one transform of half the size
 * as real and imaginary parts, and are told apart afterwards.
 */
function transform(sound: Float32Array, bins: number): Spectrum {
  const re = workRe;
  const im = workIm;
  for (let i = 0; i < HALF; i++) {
    const to = SHUFFLE[i];
    re[to] = (sound[2 * i] * FADE[2 * i] * 4) / SIZE;
    im[to] = (sound[2 * i + 1] * FADE[2 * i + 1] * 4) / SIZE;
  }
  for (let half = 1; half < HALF; half *= 2) {
    const step = HALF / half;
    for (let j = 0; j < half; j++) {
      const cos = COS[j * step];
      const sin = SIN[j * step];
      for (let a = j; a < HALF; a += 2 * half) {
        const b = a + half;
        const turnedRe = re[b] * cos - im[b] * sin;
        const turnedIm = re[b] * sin + im[b] * cos;
        re[b] = re[a] - turnedRe;
        im[b] = im[a] - turnedIm;
        re[a] += turnedRe;
        im[a] += turnedIm;
      }
    }
  }
  const result = { size: new Float32Array(bins), re: new Float32Array(bins), im: new Float32Array(bins) };
  for (let i = 0; i < bins; i++) {
    const mirror = (HALF - i) % HALF;
    const evenRe = (re[i] + re[mirror]) / 2;
    const evenIm = (im[i] - im[mirror]) / 2;
    const oddRe = (im[i] + im[mirror]) / 2;
    const oddIm = (re[mirror] - re[i]) / 2;
    const real = evenRe + oddRe * COS[i] - oddIm * SIN[i];
    const imaginary = evenIm + oddRe * SIN[i] + oddIm * COS[i];
    result.re[i] = real;
    result.im[i] = imaginary;
    result.size[i] = Math.sqrt(real * real + imaginary * imaginary);
  }
  return result;
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

const median = (values: Float32Array) => values.toSorted()[values.length >> 1];

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

const likeness = (a: number[], b: number[]) => sum(a.map((value, i) => value * b[i]));

const middle = (evidence: { pitch: number }[]) => sum(evidence.map((e) => e.pitch)) / evidence.length;

const decibels = (power: number) => 10 * Math.log10(power + 1e-10);
