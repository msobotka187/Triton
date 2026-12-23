import { describe, expect, it } from 'vitest';
import { PitchDetector, WINDOW, type Calibration, type Heard } from '../src/pitch';

interface Struck {
  midi: number;
  at: number;
  /** When the key goes up; the string is damped from there. */
  until: number;
}

/** A piano-like tone: decaying overtones with a sudden start. */
function record(notes: Struck[], seconds: number, rate = 48000, volume = 0.2): Float32Array {
  const sound = new Float32Array(Math.round(seconds * rate));
  for (const { midi, at, until } of notes) {
    const base = 440 * 2 ** ((midi - 69) / 12);
    for (let i = Math.round(at * rate); i < sound.length; i++) {
      const t = i / rate - at;
      const damped = Math.exp(-Math.max(0, i / rate - until) / 0.05);
      if (damped < 1e-4) break;
      let value = 0;
      for (let n = 1; n <= 5; n++) value += Math.sin(2 * Math.PI * base * n * t) * 0.5 ** (n - 1) * Math.exp(-t * n);
      sound[i] += value * volume * damped * Math.min(1, t / 0.004);
    }
  }
  return sound;
}

function listen(sound: Float32Array, rate = 48000, expected?: number, calibration?: Calibration) {
  const detector = new PitchDetector(rate, calibration);
  const heard: (Heard & { time: number })[] = [];
  for (let end = WINDOW; end <= sound.length; end += Math.round(rate / 60)) {
    const note = detector.hear(sound.subarray(end - WINDOW, end), end / rate, expected);
    if (note) heard.push({ ...note, time: end / rate });
  }
  return heard;
}

const midis = (heard: { midi: number }[]) => heard.map((h) => h.midi);

describe('pitch detector', () => {
  it.each([44100, 48000])('hears every key of the on-screen piano once, at %i Hz', (rate) => {
    const keys = Array.from({ length: 39 }, (_, i) => 50 + i);
    const notes = keys.map((midi, i) => ({ midi, at: 0.2 + i * 0.4, until: 0.5 + i * 0.4 }));
    const heard = listen(record(notes, 16, rate), rate);
    expect(midis(heard)).toEqual(keys);
    heard.forEach(({ time }, i) => expect(time - notes[i].at).toBeLessThan(0.2));
  });

  it('hears a repeated key each time it is struck', () => {
    const notes = [0, 1, 2, 3].map((i) => ({ midi: 67, at: 0.2 + i * 0.35, until: 0.48 + i * 0.35 }));
    expect(midis(listen(record(notes, 1.8)))).toEqual([67, 67, 67, 67]);
  });

  it('hears a held note once', () => {
    expect(midis(listen(record([{ midi: 60, at: 0.2, until: 3 }], 3)))).toEqual([60]);
  });

  it('hears a held note once even when it swells, as detuned strings do', () => {
    // Two strings 0.6 Hz apart: they cancel out and come back about every 1.7 s.
    const sound = Float32Array.from({ length: 5 * 48000 }, (_, i) => {
      const t = i / 48000 - 0.2;
      if (t < 0) return 0;
      let value = 0;
      for (const base of [698.5, 699.1]) {
        for (let n = 1; n <= 4; n++) value += Math.sin(2 * Math.PI * base * n * t) * 0.1 ** (n - 1);
      }
      return value * 0.1 * Math.exp(-t * 0.8) * Math.min(1, t / 0.004);
    });
    expect(midis(listen(sound, 48000, 77))).toEqual([77]);
  });

  it('hears a key repeated almost seven times a second', () => {
    const strike = (at: number, volume: number) => record([{ midi: 77, at, until: at + 0.1 }], 1.6, 48000, volume);
    const parts = [0.2, 0.15, 0.18, 0.13, 0.2, 0.14, 0.2].map((volume, i) => strike(0.2 + i * 0.15, volume));
    const sound = parts[0].map((_, i) => parts.reduce((sum, part) => sum + part[i], 0));
    expect(midis(listen(sound, 48000, 77))).toEqual(Array(7).fill(77));
  });

  it('hears a quiet piano', () => {
    expect(midis(listen(record([{ midi: 72, at: 0.2, until: 1 }], 1, 48000, 0.004)))).toEqual([72]);
  });

  it('does not take what already rings after a reset for a new note', () => {
    const sound = record([{ midi: 64, at: 0.1, until: 3 }], 2);
    const detector = new PitchDetector(48000);
    for (let end = 48000; end <= sound.length; end += 800) {
      expect(detector.hear(sound.subarray(end - WINDOW, end), end / 48000)).toBeNull();
    }
  });

  it('hears the expected note sooner, and never mistakes another for it', () => {
    const sound = record([{ midi: 64, at: 0.2, until: 0.8 }], 1);
    const [plain] = listen(sound);
    const [awaited] = listen(sound, 48000, 64);
    expect(awaited.time).toBeLessThan(plain.time - 0.02);
    for (const other of [52, 63, 65, 71, 76]) expect(midis(listen(sound, 48000, other)), `${other}`).toEqual([64]);
  });

  describe('with a calibrated piano', () => {
    const keys = Array.from({ length: 25 }, (_, i) => 57 + i);
    const play = (offset: number) =>
      record(keys.map((k, i) => ({ midi: k + offset, at: 0.2 + i * 0.4, until: 0.5 + i * 0.4 })), 10.4);

    it('follows a piano more than half a semitone flat', () => {
      const flat = play(-0.55);
      expect(midis(listen(flat))).not.toEqual(keys);
      const calibration = { keys: listen(flat).map((h, i) => ({ ...h, midi: keys[i] })) };
      expect(midis(listen(flat, 48000, undefined, calibration))).toEqual(keys);
    });

    it('needs longer proof for a sound unlike the piano', () => {
      const calibration = { keys: listen(play(0)) };
      const hum = Float32Array.from({ length: 48000 }, (_, i) =>
        i < 9600 || i > 14400 ? 0 : 0.2 * Math.sin((2 * Math.PI * 440 * 2 * i) / 48000) + 0.05 * Math.sin((2 * Math.PI * 440 * i) / 48000));
      expect(midis(listen(hum))).toEqual([69]);
      expect(midis(listen(hum, 48000, 69, calibration))).toEqual([]);
    });
  });

  it('ignores silence, noise and a sliding voice', () => {
    expect(listen(new Float32Array(48000))).toEqual([]);

    let seed = 1;
    const noise = Float32Array.from({ length: 96000 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.3);
    expect(listen(noise)).toEqual([]);

    let phase = 0;
    const voice = Float32Array.from({ length: 96000 }, (_, i) => {
      phase += (2 * Math.PI * (150 + (200 * i) / 96000)) / 48000;
      return 0.2 * (Math.sin(phase) + 0.6 * Math.sin(2 * phase) + 0.3 * Math.sin(3 * phase));
    });
    expect(listen(voice)).toEqual([]);
  });
});
