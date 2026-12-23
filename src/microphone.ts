import { PitchDetector, WINDOW, type Calibration, type Heard } from './pitch';

/** Hz. Everything asked for lies above; mains hum, footsteps and traffic lie below. */
const LOW_CUT = 150;

/** Why listening could not start. */
export type MicrophoneProblem = 'insecure' | 'blocked' | 'missing' | 'failed';

export class MicrophoneError extends Error {
  constructor(readonly problem: MicrophoneProblem) {
    super(`Microphone: ${problem}`);
  }
}

/** Listens to a real piano and reports each note that is struck. */
export class Microphone {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private wakeLock: WakeLockSentinel | null = null;
  private detector: PitchDetector | null = null;
  private calibration: Calibration | undefined;
  private ignoreUntil = 0;
  /** Identifies the current start, so one that was stopped meanwhile gives up. */
  private run = 0;

  constructor(
    private readonly events: {
      onNote: (heard: Heard) => void;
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
      if (this.context && document.visibilityState === 'visible') void this.keepAwake();
    });
  }

  /** Call from a click. Throws a `MicrophoneError` if there is nothing to listen to. */
  async start() {
    this.stop();
    if (!navigator.mediaDevices) {
      throw new MicrophoneError('insecure');
    }
    const run = this.run;
    const context = new AudioContext();
    void context.resume();
    let stream: MediaStream;
    try {
      // Processing meant for calls would cut off or distort a piano.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (error) {
      void context.close();
      throw new MicrophoneError(explain(error));
    }
    if (run !== this.run) {
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
      return;
    }

    this.stream = stream;
    this.context = context;
    this.useCalibration(this.calibration);
    const analyser = new AnalyserNode(context, { fftSize: WINDOW });
    const lowCut = new BiquadFilterNode(context, { type: 'highpass', frequency: LOW_CUT });
    context.createMediaStreamSource(stream).connect(lowCut).connect(analyser);
    stream.getAudioTracks()[0].addEventListener('ended', () => {
      if (run !== this.run) return;
      this.stop();
      this.events.onLost();
    });
    void this.keepAwake();

    const sound = new Float32Array(WINDOW);
    const listen = () => {
      if (run !== this.run) return;
      requestAnimationFrame(listen);
      analyser.getFloatTimeDomainData(sound);
      this.events.onLevel(loudness(sound));
      if (context.currentTime < this.ignoreUntil) return;
      const heard = this.detector?.hear(sound, context.currentTime, this.events.expected());
      if (heard) this.events.onNote(heard);
    };
    listen();
  }

  stop() {
    this.run++;
    this.stream?.getTracks().forEach((track) => track.stop());
    void this.context?.close();
    void this.wakeLock?.release();
    this.stream = this.context = this.wakeLock = this.detector = null;
    this.ignoreUntil = 0;
  }

  /** Recognise notes by this calibration, or by general rules if there is none. */
  useCalibration(calibration: Calibration | undefined) {
    this.calibration = calibration;
    if (this.context) this.detector = new PitchDetector(this.context.sampleRate, calibration);
  }

  /**
   * Skip the start of a sound the app makes itself. What rings on afterwards is
   * not mistaken for a new note.
   */
  ignore(seconds = 0.6) {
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

function explain(error: unknown): MicrophoneProblem {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') return 'blocked';
  if (name === 'NotFoundError') return 'missing';
  return 'failed';
}

/** −60 dB and below is 0, −10 dB and above is 1. */
function loudness(sound: Float32Array): number {
  const power = sound.reduce((sum, value) => sum + value * value, 0) / sound.length;
  return Math.min(1, Math.max(0, (10 * Math.log10(power + 1e-10) + 60) / 50));
}
