import { pickInput, type Source } from './inputs';
import { openKeys } from './midi';
import { PitchDetector, type Calibration, type Heard } from './pitch';

/** Hz. Everything asked for lies above; mains hum, footsteps and traffic lie below. */
const LOW_CUT = 150;

/**
 * Runs in the browser's audio thread and passes on all sound in pieces, each
 * with the time it ends. Nothing is lost while the page is busy drawing.
 */
const TAP = `
registerProcessor('tap', class extends AudioWorkletProcessor {
  piece = new Float32Array(256);
  filled = 0;
  process([[sound]]) {
    if (!sound) return true;
    this.piece.set(sound, this.filled);
    this.filled += sound.length;
    if (this.filled === this.piece.length) {
      this.port.postMessage({ sound: this.piece, time: currentTime + sound.length / sampleRate });
      this.filled = 0;
    }
    return true;
  }
});`;

/** Why listening could not start. */
export type MicrophoneProblem = 'insecure' | 'blocked' | 'missing' | 'noCable' | 'noKeys' | 'failed';

export class MicrophoneError extends Error {
  constructor(readonly problem: MicrophoneProblem) {
    super(`Microphone: ${problem}`);
  }
}

/** Listens to a real piano and reports each note that is struck. */
export class Microphone {
  private source: Source = 'microphone';
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  /** Stops listening to the keys, while the piano sends them itself. */
  private stopKeys: (() => void) | null = null;
  private wakeLock: WakeLockSentinel | null = null;
  private detector: PitchDetector | null = null;
  private calibration: Calibration | undefined;
  private anyTuning = false;
  private ignoreUntil = 0;
  /** The same by the page's clock, in ms, for a microphone that is only starting. */
  private quietFrom = 0;
  /** Identifies the current start, so one that was stopped meanwhile gives up. */
  private run = 0;

  constructor(
    private readonly events: {
      onNote: (heard: Heard) => void;
      /** A key of a piano connected by USB, sent before `onNote`: how hard it was struck, from 0 to 1. */
      onStrike: (midi: number, strength: number) => void;
      /** Keys of such a piano that are let go. */
      onReleased: (keys: number[]) => void;
      /** Keys of such a piano that stop ringing, which the pedal can delay. */
      onDamped: (keys: number[]) => void;
      /** All sound as it comes in, before any note in it is reported. */
      onSound: (sound: Float32Array, asked: number | undefined, ignored: boolean) => void;
      /** The note the player is asked for, if any. It is recognised fastest. */
      expected: () => number | undefined;
      /** Loudness from 0 to 1, many times a second. */
      onLevel: (level: number) => void;
      /** The microphone went away by itself, e.g. unplugged or taken by a call. */
      onLost: () => void;
    },
  ) {
    // The browser drops the wake lock whenever the page is hidden.
    document.addEventListener('visibilitychange', () => {
      if ((this.context || this.stopKeys) && document.visibilityState === 'visible') void this.keepAwake();
    });
  }

  /**
   * Call from a click. Throws a `MicrophoneError` if there is nothing to listen to.
   * With `keysOnly`, only a piano that sends its keys will do.
   */
  async start(source: Source, keysOnly = false) {
    this.stop();
    this.source = source;
    if (source === 'cable' && (await this.startKeys())) return;
    if (keysOnly) throw new MicrophoneError('noKeys');
    if (!navigator.mediaDevices) {
      throw new MicrophoneError('insecure');
    }
    const run = this.run;
    const context = new AudioContext();
    void context.resume();
    let stream: MediaStream;
    try {
      stream = await openInput(source);
    } catch (error) {
      void context.close();
      throw error instanceof MicrophoneError ? error : new MicrophoneError(explain(error));
    }
    const module = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
    let failed = false;
    await context.audioWorklet.addModule(module).catch(() => (failed = true));
    URL.revokeObjectURL(module);
    if (failed || run !== this.run) {
      stream.getTracks().forEach((track) => track.stop());
      if (context.state !== 'closed') void context.close();
      if (run === this.run) throw new MicrophoneError('failed');
      return;
    }

    this.stream = stream;
    this.context = context;
    this.ignoreUntil = context.currentTime + (this.quietFrom - performance.now()) / 1000;
    this.renewDetector();
    const tap = new AudioWorkletNode(context, 'tap', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
    const lowCut = new BiquadFilterNode(context, { type: 'highpass', frequency: LOW_CUT });
    context.createMediaStreamSource(stream).connect(lowCut).connect(tap);
    stream.getAudioTracks()[0].addEventListener('ended', () => {
      if (run !== this.run) return;
      this.stop();
      this.events.onLost();
    });
    void this.keepAwake();

    let power = 0;
    tap.port.onmessage = ({ data }: MessageEvent<{ sound: Float32Array; time: number }>) => {
      if (run !== this.run || !this.detector) return;
      const { sound, time } = data;
      power += (sound.reduce((sum, value) => sum + value * value, 0) / sound.length - power) / 5;
      this.events.onLevel(loudness(power));
      const expected = this.events.expected();
      const ignored = document.hidden || time < this.ignoreUntil - this.detector.warmUp;
      this.events.onSound(sound, expected, ignored);
      if (ignored) {
        this.detector.reset();
        return;
      }
      const heard = this.detector.hear(sound, expected);
      if (heard) this.events.onNote(heard);
    };
  }

  /** Read the keys themselves if the piano is connected by USB. That is better than any sound. */
  private async startKeys(): Promise<boolean> {
    const run = this.run;
    const { onNote, onStrike, onReleased, onDamped, onLevel, onLost } = this.events;
    const stop = await openKeys({
      onKey: (midi, strength) => {
        if (document.hidden) return;
        onStrike(midi, strength);
        onNote({ midi, pitch: midi, tone: [0, 0, 0, 0], loudness: 0 });
      },
      onReleased,
      onDamped,
      onLevel,
      onLost: () => {
        this.stop();
        onLost();
      },
    });
    if (stop && run === this.run) {
      this.stopKeys = stop;
      void this.keepAwake();
    } else stop?.();
    return stop !== null;
  }

  /** The piano sends its keys, so there is no sound to calibrate or record. */
  get exact(): boolean {
    return this.stopKeys !== null;
  }

  /** Samples per second, once listening to sound. */
  get sampleRate(): number | undefined {
    return this.context?.sampleRate;
  }

  stop() {
    this.run++;
    this.stream?.getTracks().forEach((track) => track.stop());
    void this.context?.close();
    void this.wakeLock?.release();
    this.stopKeys?.();
    this.stopKeys = null;
    this.stream = this.context = this.wakeLock = this.detector = null;
    this.ignoreUntil = 0;
  }

  /** Recognise notes by this calibration, or by general rules if there is none. */
  useCalibration(calibration: Calibration | undefined) {
    this.calibration = calibration;
    this.anyTuning = false;
    this.renewDetector();
  }

  /** While calibrating, the piano may be well out of tune. Lasts until the next `useCalibration`. */
  expectAnyTuning() {
    this.calibration = undefined;
    this.anyTuning = true;
    this.renewDetector();
  }

  private renewDetector() {
    if (this.context) this.detector = new PitchDetector(this.context.sampleRate, this.calibration, this.anyTuning);
  }

  /**
   * Skip the start of a sound the app makes itself. What rings on afterwards is
   * not mistaken for a new note. Through a cable only the piano is heard.
   */
  ignore(seconds = 0.6) {
    if (this.source === 'cable') return;
    this.quietFrom = performance.now() + seconds * 1000;
    if (!this.context) return;
    this.ignoreUntil = this.context.currentTime + seconds;
    this.detector?.reset();
  }

  /** Nobody touches the screen while playing a real piano. */
  private async keepAwake() {
    const run = this.run;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (run === this.run) this.wakeLock = lock;
      else void lock.release();
    } catch {
      // Not supported or refused; the screen may then switch off as usual.
    }
  }
}

function request(deviceId?: string) {
  return navigator.mediaDevices.getUserMedia({
    audio: {
      // Processing meant for calls would cut off or distort a piano.
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      ...(deviceId && { deviceId: { exact: deviceId } }),
    },
  });
}

async function openInput(source: Source): Promise<MediaStream> {
  // Browsers name the inputs only once the player has allowed one, so open any first.
  const stream = await request();
  const [track] = stream.getAudioTracks();
  const current = { deviceId: track.getSettings().deviceId ?? '', label: track.label };
  const inputs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  const input = pickInput(inputs, source, current);
  if (input === current) return stream;
  track.stop();
  if (!input) throw new MicrophoneError('noCable');
  return request(input.deviceId);
}

function explain(error: unknown): MicrophoneProblem {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') return 'blocked';
  if (name === 'NotFoundError') return 'missing';
  return 'failed';
}

/** −60 dB and below is 0, −10 dB and above is 1. */
function loudness(power: number): number {
  return Math.min(1, Math.max(0, (10 * Math.log10(power + 1e-10) + 60) / 50));
}
