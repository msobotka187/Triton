/** Hz, just below C6. No song in Basic asks for a key that high, so the microphone does not take it for one. */
const PITCH = 1044;
/** In ms. */
const LENGTH = 70;

/** The strike itself: how many times the pitch, how loud, and how fast it dies away in ms. */
const STRIKE = [
  [1.63, 0.1, 5],
  [2.29, 0.27, 2.1],
  [2.73, 0.13, 2.5],
  [3.03, 0.045, 4.5],
  [6.4, 0.08, 1.2],
  [9.1, 0.03, 0.8],
];

/** What comes back from the room: when in ms, how loud, and for how long in ms. */
const ECHOES = [
  [14.2, 0.062, 1.9],
  [20, 0.118, 4.3],
  [30.6, 0.072, 4.6],
  [43.5, 0.024, 4],
  [53.5, 0.017, 3.2],
];

/** A metronome's click like a wood block, computed. `higher` multiplies its pitch. */
export function woodBlock(sampleRate: number, higher = 1): Float32Array {
  const wave = (times: number, ms: number, phase = 0) =>
    Math.sin((2 * Math.PI * PITCH * higher * times * ms) / 1000 + phase);
  // The same noise each time, so that all clicks are alike.
  let seed = 7;
  let last = 0;
  let dull = 0;
  return Float32Array.from({ length: Math.round((sampleRate * LENGTH) / 1000) }, (_, i) => {
    const ms = (i * 1000) / sampleRate;
    const body = (0.55 * Math.min(1, (ms + 0.25) / 1.5)) / (1 + Math.exp((ms - 8.1) / 0.95));
    const echo = ECHOES.reduce((sum, [at, loud, long]) => sum + loud * Math.exp(-(((ms - at) / long) ** 2)), 0);
    const strike = STRIKE.reduce((sum, [times, loud, fade]) => sum + loud * Math.exp(-ms / fade) * wave(times, ms), 0);

    seed = (seed * 16807) % 2147483647;
    const noise = seed / 1073741823.5 - 1;
    dull += 0.35 * (noise - dull);
    const hiss = 0.09 * (noise - last) * Math.exp(-ms / 0.6) + 0.035 * dull * Math.exp(-ms / 9);
    last = noise;

    const sound = body * wave(1, ms, 0.35) + echo * (wave(1.035, ms, 1.6) + 0.11 * wave(2.24, ms)) + strike + hiss;
    return sound * Math.min(1, ms / 0.12) * Math.min(1, (LENGTH - ms) / 8);
  });
}
