import type { Source } from './inputs';
import type { Calibration, Heard } from './pitch';

/** Longer recordings end by themselves, in seconds. */
const LONGEST = 300;

/** What was going on around the sound. Times are in seconds from the start of the recording. */
export interface RecordingLog {
  date: string;
  song: string;
  key: string;
  tempo: number;
  metronome: boolean;
  device: string;
  /** The kind of piano, as chosen in the settings. */
  piano?: string;
  source?: Source;
  calibration?: Calibration;
  /** The whole song as written. */
  notes: readonly { midi: number }[];
  /** Which note the app was waiting for from then on; null if none, as during playback. */
  asked: { time: number; midi: number | null }[];
  /** What the app made of the sound. `right` is null if nothing was asked for. */
  heard: { time: number; midi: number; pitch: number; loudness: number; right: boolean | null }[];
  /** Stretches the app did not listen to, because it made sound itself. */
  ignored: { from: number; to: number }[];
}

/** Collects the sound of the microphone and what the app made of it. */
export class Recorder {
  private readonly pieces: Int16Array<ArrayBuffer>[] = [];
  private samples = 0;
  private readonly log: RecordingLog;

  constructor(
    private readonly sampleRate: number,
    about: Omit<RecordingLog, 'asked' | 'heard' | 'ignored'>,
  ) {
    this.log = { ...about, asked: [], heard: [], ignored: [] };
  }

  get seconds(): number {
    return this.samples / this.sampleRate;
  }

  get full(): boolean {
    return this.seconds >= LONGEST;
  }

  /** `asked` is the note the app waits for, `ignored` tells that it does not listen just now. */
  addSound(sound: Float32Array, asked: number | undefined, ignored: boolean) {
    const from = this.seconds;
    this.pieces.push(Int16Array.from(sound, (value) => Math.max(-1, Math.min(1, value)) * 32767));
    this.samples += sound.length;
    if (!this.log.asked.length || this.log.asked.at(-1)!.midi !== (asked ?? null)) {
      this.log.asked.push({ time: from, midi: asked ?? null });
    }
    if (!ignored) return;
    const last = this.log.ignored.at(-1);
    if (last?.to === from) last.to = this.seconds;
    else this.log.ignored.push({ from, to: this.seconds });
  }

  /** Call right after the sound in which it was heard. */
  addNote({ midi, pitch, loudness }: Heard, asked: number | undefined) {
    const right = asked === undefined ? null : midi === asked;
    this.log.heard.push({ time: this.seconds, midi, pitch, loudness, right });
  }

  /**
   * One WAV file that any player can open. The log is in a part of its own named
   * `trtn`, as JSON, which players skip.
   */
  finish(): Blob {
    const text = new TextEncoder().encode(JSON.stringify(this.log));
    const log = new Uint8Array(text.length + (text.length % 2)).fill(32); // parts have even lengths
    log.set(text);
    const size = this.samples * 2;
    const header = new DataView(new ArrayBuffer(44));
    const name = (at: number, value: string) => [...value].forEach((c, i) => header.setUint8(at + i, c.charCodeAt(0)));
    name(0, 'RIFF');
    header.setUint32(4, 36 + size + 8 + log.length, true);
    name(8, 'WAVEfmt ');
    header.setUint32(16, 16, true);
    header.setUint16(20, 1, true); // whole numbers
    header.setUint16(22, 1, true); // mono
    header.setUint32(24, this.sampleRate, true);
    header.setUint32(28, this.sampleRate * 2, true);
    header.setUint16(32, 2, true);
    header.setUint16(34, 16, true);
    name(36, 'data');
    header.setUint32(40, size, true);
    const logHeader = new DataView(new ArrayBuffer(8));
    [...'trtn'].forEach((c, i) => logHeader.setUint8(i, c.charCodeAt(0)));
    logHeader.setUint32(4, log.length, true);
    return new Blob([header, ...this.pieces, logHeader, log], { type: 'audio/wav' });
  }
}

/**
 * Save a recording in the project's `recordings` folder, which the development
 * server offers. Without that server the browser downloads it instead.
 */
export async function saveRecording(recording: Blob, song: string): Promise<'saved' | 'downloaded'> {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, '0');
  const day = [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join('-');
  const file = `${day}-${[now.getHours(), now.getMinutes(), now.getSeconds()].map(two).join('')}-${song}.wav`;
  if (import.meta.env.DEV) {
    try {
      const { ok } = await fetch(`/recordings/${file}`, { method: 'POST', body: recording });
      if (ok) return 'saved';
    } catch {
      // The server is gone; download it.
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(recording);
  link.download = file;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return 'downloaded';
}
