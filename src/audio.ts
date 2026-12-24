import * as Tone from 'tone';
import type { ExerciseNote } from './exercises';
import { clicksBetween, type Pulse } from './metronome';

/** Bundled Salamander samples; Tone.js pitch-shifts to fill the gaps. */
const SAMPLES = ['C3', 'D#3', 'F#3', 'A3', 'C4', 'D#4', 'F#4', 'A4', 'C5', 'D#5', 'F#5', 'A5', 'C6', 'D#6', 'F#6'];

/** Lift a key this far into its note, so repeated notes show as separate presses. */
const RELEASE_AT = 0.85;

/**
 * Clock ticks set aside for each run. On a new start, Tone.js still goes through
 * the last moment of the run before it, and would play any new note that has the
 * same tick. So every run counts from a number of its own; this one is hours long.
 */
const RUN_TICKS = 1e7;
/** Where a run starts, and the tick after, where its sound does: Tone.js can miss the very first. */
const ticksOf = (run: number) => ({ begin: run * RUN_TICKS, first: run * RUN_TICKS + 1 });

export interface PlaybackEvents {
  /** The note starts to sound. */
  onNote: (index: number) => void;
  /** Its key goes back up. */
  onRelease: (index: number) => void;
  onEnd: () => void;
}

type Instrument = Tone.Sampler | Tone.PolySynth;

/**
 * A click is a very short, very high tick: easy to hear through the piano, and
 * above the notes the microphone listens for.
 */
function tick(frequency: number): Tone.ToneAudioBuffer {
  const { sampleRate } = Tone.getContext();
  const sound = Float32Array.from({ length: Math.round(sampleRate * 0.03) }, (_, i) => {
    const time = i / sampleRate;
    return Math.sin(2 * Math.PI * frequency * time) * Math.exp(-time / 0.005);
  });
  return Tone.ToneAudioBuffer.fromArray(sound);
}

const noteName = (midi: number) => Tone.Frequency(midi, 'midi').toNote();

export class Audio {
  private readonly synth: Tone.PolySynth;
  private readonly sampler: Tone.Sampler;
  /** The synth covers for the samples until they load, or for good if they fail. */
  private instrument: Instrument;
  private samplesFailed = false;
  /** Identifies the current playback, so late callbacks from a stopped one do nothing. */
  private run = 0;
  private playing = false;
  /** Clicks of the current exercise, or null where there is nothing to click for. */
  private pulse: Pulse | null = null;
  private metronome = false;
  private readonly ticks = { plain: tick(5200), stressed: tick(7000) };

  constructor(onSamplesFailed: () => void) {
    this.synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.005, decay: 0.6, sustain: 0.15, release: 0.8 },
      volume: -8,
    }).toDestination();
    this.instrument = this.synth;
    this.sampler = new Tone.Sampler({
      urls: Object.fromEntries(SAMPLES.map((note) => [note, `${note.replace('#', 's')}.mp3`])),
      baseUrl: `${import.meta.env.BASE_URL}samples/salamander/`,
      release: 0.8,
      onload: () => {
        if (!this.samplesFailed) this.instrument = this.sampler;
      },
      onerror: (error) => {
        this.samplesFailed = true;
        this.instrument = this.synth;
        console.warn('Piano samples failed to load, using the synth instead.', error);
        onSamplesFailed();
      },
    }).toDestination();
  }

  /**
   * Resolves once sound can play. Browsers only allow that from a user gesture,
   * and on touch the press itself does not count, only the release. So this may
   * wait for a later call to succeed, and the first tap still sounds.
   */
  async start() {
    const context = Tone.getContext();
    if (context.state === 'running') return;
    await new Promise<void>((resolve) => {
      const check = () => {
        if (context.state !== 'running') return;
        context.off('statechange', check);
        resolve();
      };
      context.on('statechange', check);
      // A refusal is expected before the first full gesture.
      Tone.start().then(check, () => {});
    });
  }

  async playNote(midi: number, seconds = 1.2) {
    await this.start();
    this.instrument.triggerAttackRelease(noteName(midi), seconds, Tone.immediate());
  }

  /**
   * Play notes in rhythm, with `bpm` counting quarter notes. Starts at the note
   * with index `from`. Tempo changes take effect while playing.
   */
  async playSequence(
    notes: readonly ExerciseNote[],
    from: number,
    { onNote, onRelease, onEnd }: PlaybackEvents,
  ) {
    const run = this.reset();
    this.playing = true;
    await this.start();
    if (run !== this.run) return;

    const transport = Tone.getTransport();
    const origin = notes[from].start;
    const last = notes[notes.length - 1];
    const end = last.start + last.length;
    // Ticks follow the tempo; seconds would not.
    const { begin, first } = ticksOf(run);
    const at = (quarters: number) => `${first + Math.round((quarters - origin) * transport.PPQ)}i`;
    // Transport callbacks run slightly early; wait until the note is audible.
    const whenAudible = (time: number, action: () => void) =>
      window.setTimeout(
        () => {
          if (run === this.run) action();
        },
        Math.max(0, (time - Tone.immediate()) * 1000),
      );

    notes.forEach(({ midi, start, length }, index) => {
      if (index < from) return;
      transport.schedule((time) => {
        const seconds = length * Tone.Time('4n').toSeconds();
        this.instrument.triggerAttackRelease(noteName(midi), seconds * 0.95, time);
        whenAudible(time, () => onNote(index));
      }, at(start));
      transport.schedule((time) => {
        whenAudible(time, () => onRelease(index));
      }, at(start + length * RELEASE_AT));
    });
    for (const click of this.pulse ? clicksBetween(this.pulse, origin, end) : []) {
      transport.schedule((time) => this.click(time, click.stressed), at(click.at));
    }
    transport.schedule((time) => {
      whenAudible(time, () => {
        this.stopSequence();
        onEnd();
      });
    }, at(end));
    transport.start('+0.05', `${begin}i`);
  }

  setTempo(bpm: number) {
    Tone.getTransport().bpm.value = bpm;
  }

  stopSequence() {
    this.reset();
    this.playing = false;
    this.instrument.releaseAll();
    void this.clickAlong();
  }

  /** Clicks sound along with playback, and by themselves while practising. */
  setMetronome(on: boolean) {
    this.metronome = on;
    if (!this.playing) void this.clickAlong();
  }

  /** Null silences the metronome, whether it is on or not. */
  setPulse(pulse: Pulse | null) {
    this.pulse = pulse;
    if (!this.playing) void this.clickAlong();
  }

  /** One click, to show what the metronome sounds like. */
  async sampleClick() {
    await this.start();
    this.click(Tone.immediate(), true);
  }

  private async clickAlong() {
    const run = this.reset();
    const { pulse } = this;
    if (!this.metronome || !pulse) return;
    await this.start();
    if (run !== this.run) return;
    const transport = Tone.getTransport();
    const { begin, first } = ticksOf(run);
    let quarters = 0;
    transport.scheduleRepeat(
      (time) => {
        this.click(time, pulse.bar > 0 && quarters % pulse.bar === 0);
        quarters += pulse.beat;
      },
      `${Math.round(pulse.beat * transport.PPQ)}i`,
      `${first}i`,
    );
    transport.start('+0.05', `${begin}i`);
  }

  private click(time: number, stressed: boolean) {
    if (this.playing && !this.metronome) return;
    const source = new Tone.ToneBufferSource(stressed ? this.ticks.stressed : this.ticks.plain);
    source.toDestination().start(time, 0, undefined, stressed ? 0.7 : 0.45);
  }

  /** Clear the transport. Returns the number of the run that may use it now. */
  private reset(): number {
    const transport = Tone.getTransport();
    transport.stop();
    transport.cancel();
    transport.position = 0;
    return ++this.run;
  }
}
