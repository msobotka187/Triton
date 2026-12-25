import * as Tone from 'tone';
import type { ExerciseNote } from './exercises';
import { clicksBetween, roundOf, type Click, type Pulse } from './metronome';
import { woodBlock } from './wood-block';

/** Bundled Salamander samples; Tone.js pitch-shifts to fill the gaps. */
const SAMPLES = ['C3', 'D#3', 'F#3', 'A3', 'C4', 'D#4', 'F#4', 'A4', 'C5', 'D#5', 'F#5', 'A5', 'C6', 'D#6', 'F#6'];

/** Part of a sample's loudest point at which its note begins. */
const ONSET = 0.05;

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
  /** Asked shortly before the end: whether to go on from the first note without a break. */
  goesRound: () => boolean;
  onEnd: () => void;
}

/** Times are in quarter notes. */
interface Sound {
  midi: number;
  start: number;
  length: number;
  /** From 0 to 1. */
  volume: number;
}

/** What is played from one place of a sheet to another. */
export interface Passage<T extends Sound> {
  /** In the order they start. */
  notes: readonly T[];
  clicks: readonly Click[];
  /** Times to be told about, whether a note starts there or not. */
  places: readonly number[];
  from: number;
  end: number;
}

export interface ScorePlayback<T extends Sound> extends Passage<T> {
  /** Clicks before `from` that sound even if the metronome is off, for the player to join in. */
  countIn?: readonly Click[];
  /** Asked shortly before the end: what to play right after it, or null for nothing. */
  next?: () => Passage<T> | null;
  /** These start to sound together. */
  onNotes: (notes: T[]) => void;
  onRelease: (note: T) => void;
  onPlace: (time: number) => void;
  /** One of the clicks before the start sounds. */
  onCount?: (index: number) => void;
  onEnd: () => void;
}

/** Brings p and f a little further apart. */
const CONTRAST = 1.1;

/** Prepare only this much of a sheet at a time, in quarter notes, as long ones have thousands of notes. */
const AHEAD = 8;
/** So long before the end of a passage it is decided how to go on, in quarter notes. */
const DECIDE = 0.25;

/** No speakers take longer than this, in seconds. Some browsers report nonsense at first. */
const MOST_LATENCY = 0.5;

type Instrument = Tone.Sampler | Tone.PolySynth;

// The least delay the browser offers, so that a real piano sounds here as it is played.
// Tone.js passes seconds on to the browser as well, though its types only know the names.
Tone.setContext(new Tone.Context({ latencyHint: 0 as unknown as 'interactive' }), true);

const block = (higher: number) => Tone.ToneAudioBuffer.fromArray(woodBlock(Tone.getContext().sampleRate, higher));

/** Samples begin with some silence, which would delay every note. */
function withoutSilence(sample: Tone.ToneAudioBuffer): Tone.ToneAudioBuffer {
  const sound = sample.getChannelData(0);
  const loudest = sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  const onset = sound.findIndex((value) => Math.abs(value) > loudest * ONSET);
  return sample.slice(Math.max(0, onset / sample.sampleRate - 0.001));
}

const noteName = (midi: number) => Tone.Frequency(midi, 'midi').toNote();

export class Audio {
  /** These cover for the samples until they load, or for good if they fail. */
  private instrument: Instrument;
  /** Plays the keys of a real piano, apart from playback, so that neither cuts off the other. */
  private keys: Instrument;
  /** Identifies the current playback, so late callbacks from a stopped one do nothing. */
  private run = 0;
  private playing = false;
  /** Down, keys ring on after they are let go, both those on the screen and those of a real piano that sound here. */
  private pedal = false;
  /** Keys that only the pedal keeps ringing. */
  private readonly ringing = { screen: new Set<number>(), piano: new Set<number>() };
  /** Told when playback starts and stops. */
  onPlaying: (playing: boolean) => void = () => {};
  /** Clicks of the current exercise, or null where there is nothing to click for. */
  private pulse: Pulse | null = null;
  private metronome = false;
  /** The place of the piece at which the clock started. Null while nothing plays. */
  private origin: number | null = null;
  private practising = true;
  /** The first beat of a measure clicks higher than the others. */
  private stressing = true;
  private readonly blocks = { plain: block(1), stressed: block(1.3) };

  constructor(onSamplesFailed: () => void) {
    const synth = () =>
      new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.005, decay: 0.6, sustain: 0.15, release: 0.8 },
        volume: -8,
      }).toDestination();
    this.instrument = synth();
    this.keys = synth();

    let failed = false;
    const samples = new Tone.ToneAudioBuffers({
      urls: Object.fromEntries(SAMPLES.map((note) => [note, `${note.replace('#', 's')}.mp3`])),
      baseUrl: `${import.meta.env.BASE_URL}samples/salamander/`,
      onload: () => {
        if (failed) return;
        const urls = Object.fromEntries(SAMPLES.map((note) => [note, withoutSilence(samples.get(note))]));
        this.instrument = new Tone.Sampler({ urls, release: 0.8 }).toDestination();
        this.keys.releaseAll();
        this.keys = new Tone.Sampler({ urls, release: 0.3, volume: 3 }).toDestination();
      },
      onerror: (error) => {
        if (failed) return;
        failed = true;
        console.warn('Piano samples failed to load, using the synth instead.', error);
        onSamplesFailed();
      },
    });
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

  /** Sound a key on the screen. */
  async tap(midi: number) {
    // Without the samples, notes do not fade by themselves.
    if (!this.pedal || this.instrument instanceof Tone.PolySynth) return this.playNote(midi);
    await this.start();
    const now = Tone.immediate();
    this.instrument.triggerRelease(noteName(midi), now);
    this.instrument.triggerAttack(noteName(midi), now);
    this.ringing.screen.add(midi);
  }

  setPedal(down: boolean) {
    this.pedal = down;
    if (down) return;
    this.hush();
    const { piano } = this.ringing;
    this.keys.triggerRelease([...piano].map(noteName), Tone.immediate());
    piano.clear();
  }

  /** Silence what was played on the screen. */
  private hush() {
    const { screen } = this.ringing;
    if (screen.size) this.instrument.triggerRelease([...screen].map(noteName), Tone.immediate());
    screen.clear();
  }

  /**
   * Sound a key of a real piano right away, for as long as it rings there.
   * `strength` is from 0 to 1.
   */
  strike(midi: number, strength: number) {
    // By the time sound may play, the moment has passed.
    if (Tone.getContext().state !== 'running') return void this.start();
    const now = Tone.immediate();
    this.ringing.piano.delete(midi);
    this.keys.triggerRelease(noteName(midi), now);
    this.keys.triggerAttack(noteName(midi), now, strength ** 1.5);
  }

  /** Silence all keys of a real piano. */
  dampAll() {
    this.ringing.piano.clear();
    this.keys.releaseAll(Tone.immediate());
  }

  /** These keys of a real piano stop ringing. */
  damp(keys: number[]) {
    if (this.pedal) for (const midi of keys) this.ringing.piano.add(midi);
    else this.keys.triggerRelease(keys.map(noteName), Tone.immediate());
  }

  /**
   * Play notes in rhythm, with `bpm` counting quarter notes. Starts at the note
   * with index `from`. Tempo changes take effect while playing.
   */
  async playSequence(
    notes: readonly ExerciseNote[],
    from: number,
    { onNote, onRelease, goesRound, onEnd }: PlaybackEvents,
  ) {
    const run = this.reset();
    this.setPlaying(true);
    await this.start();
    if (run !== this.run) return;

    const transport = Tone.getTransport();
    const origin = notes[from].start;
    const last = notes[notes.length - 1];
    const end = last.start + last.length;
    // Ticks follow the tempo; seconds would not.
    const { begin, first } = ticksOf(run);
    const at = (quarters: number) => `${first + Math.round((quarters - origin) * transport.PPQ)}i`;
    const whenAudible = this.whenAudible(run);
    const { pulse } = this;
    const round = pulse ? roundOf(pulse, end) : end;
    const clickAt = (start: number, clicks: readonly Click[]) => {
      for (const click of clicks) transport.scheduleOnce((time) => this.click(time, click.stressed), at(start + click.at));
    };

    /** Once through, for a piece that begins at `start`. */
    const prepare = (start: number, from: number) => {
      notes.slice(from).forEach((note, i) => {
        const begins = start + note.start;
        transport.scheduleOnce((time) => {
          const seconds = note.length * Tone.Time('4n').toSeconds();
          this.instrument.triggerAttackRelease(noteName(note.midi), seconds * 0.95, time);
          whenAudible(time, () => onNote(from + i));
        }, at(begins));
        transport.scheduleOnce((time) => {
          whenAudible(time, () => onRelease(from + i));
        }, at(begins + note.length * RELEASE_AT));
      });
      if (pulse) clickAt(start, clicksBetween(pulse, start ? 0 : origin, end));
      transport.scheduleOnce(() => {
        if (goesRound()) {
          if (pulse) clickAt(start, clicksBetween(pulse, end, round));
          prepare(start + round, 0);
          transport.scheduleOnce((time) => whenAudible(time, () => (this.origin = origin - start - round)), at(start + round));
          return;
        }
        transport.scheduleOnce((time) => {
          whenAudible(time, () => {
            this.stopSequence();
            onEnd();
          });
        }, at(start + end));
      }, at(start + end - last.length / 2));
    };
    prepare(0, from);
    this.origin = origin;
    transport.start('+0.05', `${begin}i`);
  }

  /** Play any number of notes at once. Tempo changes take effect while playing. */
  async playScore<T extends Sound>(score: ScorePlayback<T>) {
    const { countIn = [], next, onNotes, onRelease, onPlace, onCount, onEnd } = score;
    const from = countIn[0]?.at ?? score.from;
    const run = this.reset();
    this.setPlaying(true);
    await this.start();
    if (run !== this.run) return;

    const transport = Tone.getTransport();
    const { begin, first } = ticksOf(run);
    const whenAudible = this.whenAudible(run);

    /** Prepare a passage that is played `shift` later than it stands in the sheet, as others were played before. */
    const play = ({ notes, clicks, places, from: start, end }: Passage<T>, shift: number) => {
      const at = (quarters: number) => `${first + Math.round((quarters + shift - from) * transport.PPQ)}i`;
      const chords: T[][] = [];
      for (const note of notes) {
        const chord = chords.at(-1);
        if (chord && note.start - chord[0].start < 0.001) chord.push(note);
        else chords.push([note]);
      }
      const done = { chord: 0, click: 0, place: 0 };
      const prepare = (until: number) => {
        for (; done.place < places.length && places[done.place] < until; done.place++) {
          const place = places[done.place];
          transport.schedule((time) => whenAudible(time, () => onPlace(place)), at(place));
        }
        for (; done.chord < chords.length && chords[done.chord][0].start < until; done.chord++) {
          const chord = chords[done.chord];
          transport.schedule((time) => {
            const quarter = Tone.Time('4n').toSeconds();
            for (const { midi, length, volume } of chord) {
              this.instrument.triggerAttackRelease(noteName(midi), length * quarter * 0.95, time, volume ** CONTRAST);
            }
            whenAudible(time, () => onNotes(chord));
          }, at(chord[0].start));
          for (const note of chord) {
            transport.schedule((time) => whenAudible(time, () => onRelease(note)), at(note.start + note.length * RELEASE_AT));
          }
        }
        for (; done.click < clicks.length && clicks[done.click].at < until; done.click++) {
          const { at: start, stressed } = clicks[done.click];
          transport.schedule((time) => this.click(time, stressed), at(start));
        }
        if (until < end) transport.schedule(() => prepare(until + AHEAD), at(until - AHEAD / 2));
      };
      prepare(start + AHEAD);
      transport.schedule(() => {
        const passage = next?.();
        if (passage) {
          const later = end + shift - passage.from;
          transport.schedule((time) => whenAudible(time, () => (this.origin = from - later)), at(end));
          play(passage, later);
          return;
        }
        transport.schedule((time) => {
          whenAudible(time, () => {
            this.stopSequence();
            onEnd();
          });
        }, at(end));
      }, at(end - Math.min(DECIDE, (end - start) / 2)));
    };
    countIn.forEach(({ at: start, stressed }, index) => {
      transport.schedule((time) => {
        this.sound(time, stressed);
        whenAudible(time, () => onCount?.(index));
      }, `${first + Math.round((start - from) * transport.PPQ)}i`);
    });
    play(score, 0);
    this.origin = from;
    transport.start('+0.05', `${begin}i`);
  }

  /** The place of the sheet that is heard right now, and how many seconds a quarter note takes. Null while no sheet plays. */
  get heard(): { at: number; quarter: number } | null {
    if (this.origin === null) return null;
    const transport = Tone.getTransport();
    // What sounds now was sent to the speakers a little earlier.
    const { outputLatency = 0 } = Tone.getContext().rawContext as Partial<AudioContext>;
    const ticks = transport.getTicksAtTime(Tone.immediate() - Math.min(outputLatency, MOST_LATENCY)) - ticksOf(this.run).first;
    return { at: this.origin + ticks / transport.PPQ, quarter: 60 / transport.bpm.value };
  }

  /** Transport callbacks run slightly early; this waits until the sound can be heard. */
  private whenAudible(run: number) {
    return (time: number, action: () => void) =>
      window.setTimeout(
        () => {
          if (run === this.run) action();
        },
        Math.max(0, (time - Tone.immediate()) * 1000),
      );
  }

  setTempo(bpm: number) {
    Tone.getTransport().bpm.value = bpm;
  }

  stopSequence() {
    this.reset();
    this.setPlaying(false);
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

  /** Whether anyone is there to practise, or the clicks are for playback only. */
  setPractising(on: boolean) {
    this.practising = on;
    if (!this.playing) void this.clickAlong();
  }

  setStress(on: boolean) {
    this.stressing = on;
  }

  /** The first beats of a measure, to show what the metronome sounds like. Not while it clicks anyway. */
  async sampleClicks(beats: number) {
    if (this.metronome && (this.playing || (this.practising && this.pulse))) return;
    await this.start();
    const now = Tone.immediate();
    for (let n = 0; n < beats; n++) this.sound(now + n * 0.5, n === 0);
  }

  private async clickAlong() {
    const run = this.reset();
    const { pulse } = this;
    if (!this.metronome || !this.practising || !pulse) return;
    await this.start();
    if (run !== this.run) return;
    const transport = Tone.getTransport();
    const { begin, first } = ticksOf(run);
    const clicks = Math.round(pulse.bar / pulse.beat);
    let n = 0;
    transport.scheduleRepeat(
      (time) => {
        this.click(time, clicks > 0 && n % clicks === 0);
        n++;
      },
      `${Math.round(pulse.beat * transport.PPQ)}i`,
      `${first}i`,
    );
    transport.start('+0.05', `${begin}i`);
  }

  private click(time: number, stressed: boolean) {
    if (this.playing && !this.metronome) return;
    this.sound(time, stressed);
  }

  private sound(time: number, stressed: boolean) {
    const higher = stressed && this.stressing;
    const source = new Tone.ToneBufferSource(higher ? this.blocks.stressed : this.blocks.plain);
    source.toDestination().start(time, 0, undefined, higher ? 0.66 : 0.6);
  }

  /** Clear the transport. Returns the number of the run that may use it now. */
  private setPlaying(playing: boolean) {
    this.playing = playing;
    this.hush();
    this.onPlaying(playing);
  }

  private reset(): number {
    const transport = Tone.getTransport();
    this.origin = null;
    transport.stop();
    transport.cancel();
    transport.position = 0;
    return ++this.run;
  }
}
