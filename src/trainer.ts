import type { Audio } from './audio';
import { Calibrator, FEWEST } from './calibration';
import { keysForMelody, melodyExercise, type Exercise } from './exercises';
import { STRINGS } from './i18n';
import { ALL_NOTES } from './melodies';
import { showStar } from './menu';
import { pulseOf } from './metronome';
import { ICONS } from './icons';
import type { Source } from './inputs';
import { Microphone, MicrophoneError } from './microphone';
import type { SongPage } from './mini-player';
import { Piano } from './piano';
import type { Pianos } from './pianos';
import type { Heard } from './pitch';
import { keyNameOf } from './note-names';
import { Practice, Stats } from './practice';
import { Recorder, saveRecording } from './recorder';
import type { ScaleMenu } from './scale-menu';
import type { Settings } from './settings';
import { exerciseOf, keyOf, nextSong, originOf, previousSong, titleOf, type Song } from './songs';
import { Staff } from './staff';
import { keyById, KEYS, type Key } from './theory';
import { fitTitle } from './title';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const ui = {
  title: $('title'),
  origin: $('origin'),
  star: $('star'),
  staff: $('staff'),
  listen: $<HTMLButtonElement>('listen'),
  record: $<HTMLButtonElement>('record'),
  sound: $<HTMLButtonElement>('sound'),
  play: $<HTMLButtonElement>('play'),
  pause: $<HTMLButtonElement>('pause'),
  restart: $<HTMLButtonElement>('restart'),
  repeat: $<HTMLButtonElement>('repeat'),
  figures: $('figures'),
  score: $('score'),
  percent: $('percent'),
  streak: $('streak'),
  message: $('message'),
  forward: $<HTMLButtonElement>('forward'),
  backward: $<HTMLButtonElement>('backward'),
  next: $<HTMLButtonElement>('next'),
  skip: $<HTMLButtonElement>('skip'),
  cancel: $<HTMLButtonElement>('cancel'),
  togglePiano: $<HTMLButtonElement>('toggle-piano'),
};

/** How long a passing message covers the figures, in ms. */
const BRIEF = 2500;
const LONGER = 6000;

/**
 * A clicked note sounds this long, in seconds, and the microphone waits until it
 * has faded: it is the very note asked for, so it would count as the player's.
 */
const SAMPLE = 0.8;
const SAMPLE_FADED = 1.3;

/** The page of Pro mode, which shares the real piano. */
interface ProPage {
  press(midi: number): void;
  letGo(midi: number): void;
  notice(text: string): void;
}

/** The page where one song is practised. */
export class Trainer implements SongPage {
  private readonly staff: Staff;
  private readonly piano = new Piano($('piano'), (midi) => this.pressKey(midi));
  private readonly microphone: Microphone;
  /** What the microphone was last started with. */
  private heardThrough: Source = 'microphone';
  private readonly stats = new Stats();
  /** The song that "next" or "previous" leads to, which keeps the score. */
  private following: Song | null = null;

  /** Null while the menu is open. */
  private song: Song | null = null;
  private isBehind = false;
  private key: Key = keyById('C-major');
  private exercise!: Exercise;
  private practice!: Practice;
  /** The note that playback has reached, or null when nothing plays. */
  private playingNote: number | null = null;
  private listening = false;
  /** In Pro, only a piano that sends its keys can be used. */
  private pro = false;
  /** Set while the player goes through the keys to calibrate. */
  private calibrator: Calibrator | null = null;
  /** Set while the microphone is being recorded. */
  private recorder: Recorder | null = null;
  /** The first attempt at each note of this run: what was played instead, or null if it was right. */
  private tried = new Map<number, number | null>();
  private messageTimer = 0;

  constructor(
    private readonly settings: Settings,
    private readonly pianos: Pianos,
    private readonly audio: Audio,
    private readonly scales: ScaleMenu,
    private readonly proPage: ProPage,
    private readonly onChange: () => void,
  ) {
    this.staff = new Staff(ui.staff, (index) => this.goTo(index), {
      get: () => settings.noteSize,
      set: (size) => {
        settings.noteSize = size;
        onChange();
      },
    });
    this.microphone = new Microphone({
      onNote: (heard) => {
        this.recorder?.addNote(heard, this.asked);
        this.hearKey(heard);
      },
      onStrike: (midi, strength) => {
        if (settings.keySound) this.audio.strike(midi, strength);
        if (this.pro) proPage.press(midi);
        else this.piano.press(midi);
      },
      onReleased: (keys) => {
        for (const midi of keys) {
          this.piano.letGo(midi);
          proPage.letGo(midi);
        }
      },
      onDamped: (keys) => this.audio.damp(keys),
      onSound: (sound, asked, ignored) => {
        this.recorder?.addSound(sound, asked, ignored);
        if (this.recorder?.full) void this.stopRecording();
      },
      expected: () => this.asked,
      onLevel: (level) => ui.listen.style.setProperty('--level', level.toFixed(2)),
      onLost: () => {
        if (this.calibrator) this.begin();
        this.showListening(false);
        void this.stopRecording();
        const { cableStopped, microphoneStopped } = this.strings;
        this.notice(this.heardThrough === 'cable' ? cableStopped : microphoneStopped);
        this.showSource();
      },
    });
    this.microphone.useCalibration(this.calibration);
    this.showSource();
    this.showSound();

    ui.listen.addEventListener('click', () => void this.toggleListening());
    ui.record.addEventListener('click', () => void this.toggleRecording());
    ui.sound.addEventListener('click', () => {
      settings.keySound = !settings.keySound;
      onChange();
      this.showSound();
      if (!settings.keySound) this.audio.dampAll();
    });
    ui.play.addEventListener('click', () => this.play());
    ui.pause.addEventListener('click', () => this.pause());
    ui.restart.addEventListener('click', () => this.restart());
    ui.repeat.addEventListener('click', () => {
      settings.repeat = !settings.repeat;
      onChange();
      this.showRepeat();
      if (this.song && !this.playing && this.practice.finished && this.goesRound) this.goOn();
    });
    this.showRepeat();
    for (const button of [ui.forward, ui.next, ui.backward]) {
      // Replaced, so that going back leads to the menu and not through every song.
      button.addEventListener('click', () => {
        this.following = button === ui.backward ? previousSong(this.song!) : nextSong(this.song!);
        location.replace(`#/song/${this.following.id}`);
      });
    }
    ui.skip.addEventListener('click', () => {
      if (!this.calibrator) return;
      this.calibrator.skip();
      this.nextCalibrationKey(this.calibrator);
    });
    ui.cancel.addEventListener('click', () => this.begin());
    ui.togglePiano.addEventListener('click', () => this.togglePiano());
    window.addEventListener('resize', () => fitTitle(ui.title));
    document.fonts.addEventListener('loadingdone', () => fitTitle(ui.title));
  }

  private get strings() {
    return STRINGS[this.settings.language];
  }

  private get calibration() {
    return this.pianos.chosen.calibration;
  }

  private get source() {
    return this.pianos.chosen.source;
  }

  /** What to listen through. */
  private get wanted(): Source {
    return this.pro ? 'cable' : this.source;
  }

  /** Whether the page of Pro mode is open. A piano that sends its keys stays connected between the two. */
  usePro(pro: boolean) {
    this.pro = pro;
    if (pro && this.listening && !this.microphone.exact) {
      this.microphone.stop();
      this.showListening(false);
    }
    this.showSource();
  }

  private showSource() {
    ui.listen.querySelector('.icon')!.outerHTML = ICONS[this.listening ? this.heardThrough : this.wanted];
  }

  private showRepeat() {
    ui.repeat.setAttribute('aria-pressed', String(this.settings.repeat));
  }

  private showSound() {
    const { keySound } = this.settings;
    ui.sound.innerHTML = keySound ? ICONS.sound : ICONS.muted;
    ui.sound.setAttribute('aria-pressed', String(keySound));
  }

  /** Listen for the piano that is chosen now. */
  changePiano() {
    if (this.calibrator) this.begin();
    void this.stopRecording();
    this.microphone.useCalibration(this.calibration);
    this.showSource();
    if (!this.listening || this.wanted === this.heardThrough) return;
    this.microphone.stop();
    this.showListening(false);
    void this.startListening();
  }

  get playing() {
    return this.playingNote !== null;
  }

  get current() {
    return this.song;
  }

  get behind() {
    return this.isBehind;
  }

  set behind(behind: boolean) {
    if (behind) void this.stopRecording();
    this.isBehind = behind;
  }

  beside(step: 1 | -1) {
    return this.song && (step > 0 ? nextSong : previousSong)(this.song);
  }

  comeBack() {
    this.relabel();
  }

  private nameOf(midi: number) {
    return keyNameOf(midi, this.key.signature, this.settings.language);
  }

  /** Go to a song. Only "next" brings the score along. */
  open(song: Song) {
    if (song === this.following) this.stats.carry();
    else this.stats.clear();
    this.following = null;
    this.show(song);
  }

  /** Show a song from its first note. Random notes are drawn anew. */
  private show(song: Song) {
    this.song = song;
    this.key = keyOf(song, this.settings.scales);
    this.exercise = exerciseOf(song, this.key);
    this.relabel();
    this.begin();
  }

  close() {
    if (!this.song) return;
    void this.stopRecording();
    this.stopPlayback();
    this.endCalibration();
    this.piano.clear();
    this.audio.setPulse(null);
    this.song = null;
  }

  /** Update everything that is written in the player's language or shows a setting. */
  relabel() {
    const { song, settings, strings } = this;
    ui.togglePiano.textContent = this.piano.hidden ? strings.show : strings.hide;
    ui.togglePiano.ariaLabel = this.piano.hidden ? strings.showPiano : strings.hidePiano;
    if (!song) return;
    const { language } = settings;
    ui.title.textContent = titleOf(song, language);
    ui.origin.textContent = originOf(song, language);
    showStar(ui.star, settings.favourites.includes(song.id), strings);
    const { melody } = song;
    // All notes are the same keys in any scale, so they come in C major only.
    const keys = melody === ALL_NOTES ? [this.key] : melody ? keysForMelody(melody) : KEYS;
    this.scales.show(keys, this.key, language, (id) => {
      settings.scales[song.id] = id;
      this.onChange();
      this.stats.carry();
      this.show(song);
    });
    fitTitle(ui.title);
    if (this.calibrator) this.askForKey(this.calibrator);
  }

  /** Back to the first note of the exercise, with nothing counted in it. */
  private begin() {
    this.stopPlayback();
    this.endCalibration();
    this.stats.reset();
    this.audio.setPulse(pulseOf(this.exercise));
    this.startRun();
    this.showFigures();
  }

  private startRun() {
    this.piano.clear();
    this.practice = new Practice(this.exercise.notes, this.stats);
    this.tried.clear();
    this.staff.show(this.exercise, this.key);
    this.staff.highlight(0);
  }

  // The middle of the panel: the figures, or a message in their place.

  private showFigures() {
    window.clearTimeout(this.messageTimer);
    ui.score.textContent = `${this.stats.correct}/${this.stats.total}`;
    ui.percent.textContent = this.stats.percent === null ? '–' : `${this.stats.percent}%`;
    ui.streak.textContent = String(this.stats.streak);
    ui.figures.hidden = false;
    ui.message.textContent = '';
    ui.next.hidden = !(this.practice.finished && this.song?.melody && this.song.category !== 'exercises');
    ui.skip.hidden = ui.cancel.hidden = true;
  }

  /** Without a time, the message stays until something else is shown. */
  private say(text: string, time?: number) {
    window.clearTimeout(this.messageTimer);
    ui.message.textContent = text;
    ui.figures.hidden = true;
    ui.next.hidden = true;
    ui.skip.hidden = ui.cancel.hidden = !this.calibrator;
    if (time) {
      this.messageTimer = window.setTimeout(() => {
        if (this.calibrator) this.askForKey(this.calibrator);
        else this.showFigures();
      }, time);
    }
  }

  notice(text: string) {
    if (this.song) this.say(text, LONGER);
    else if (this.pro) this.proPage.notice(text);
  }

  // Practising

  private pressKey(midi: number) {
    if (this.playing) return;
    this.microphone.ignore();
    void this.audio.tap(midi);
    if (this.calibrator) return;
    this.judge(midi);
  }

  /** A note on the real piano counts like a click, but does not sound here. */
  private hearKey(heard: Heard) {
    if (!this.song || this.playing || this.isBehind) return;
    if (this.calibrator) {
      this.calibrateKey(this.calibrator, heard);
      return;
    }
    const { strings, piano, practice } = this;
    const { midi } = heard;
    const note = this.nameOf(midi);
    // With the piano hidden, nothing gives the right note away.
    const wrongOctave = !piano.hidden && !practice.finished && (midi - practice.notes[practice.index].midi) % 12 === 0;
    this.judge(midi, wrongOctave ? strings.heardOctave(note) : strings.heard(note));
    const { index } = practice;
    const missed = practice === this.practice && practice.catchUp();
    if (!missed) return;
    const instead = this.tried.get(index) ?? midi;
    for (let i = index; i < practice.index; i++) this.tried.set(i, i < index + missed.length ? instead : null);
    piano.clear();
    this.goOn();
    if (piano.isHeld(midi)) piano.showCorrect(midi);
    if (!practice.finished) this.say(strings.notHeard(missed.map((m) => this.nameOf(m)).join(', ')), BRIEF);
  }

  /** `heard` tells the player what the microphone made of a wrong note. */
  private judge(midi: number, heard?: string) {
    const { piano, staff, practice } = this;
    const { index, attempted } = practice;
    const answer = practice.answer(midi, performance.now() / 1000);
    if (!answer) {
      if (!piano.hidden) piano.showPressed(midi);
      return;
    }
    if (!attempted) this.tried.set(index, answer.correct ? null : midi);
    if (!answer.correct) {
      if (piano.hidden) staff.showWrong();
      else piano.showWrong(midi, answer.expected);
      if (heard) this.say(piano.hidden ? `${heard} ${this.strings.tryAgain}` : heard, BRIEF);
      else this.showFigures();
      return;
    }

    this.goOn();
    if (!piano.hidden) piano.showCorrect(midi);
  }

  /** Whether the player starts over after the last note. The one with all notes ends with what the app heard. */
  private get goesRound() {
    return this.settings.repeat && this.song!.melody !== ALL_NOTES;
  }

  /** Show the next note, or what comes after the last one. */
  private goOn() {
    const { staff, practice } = this;
    if (practice.finished) this.setPaused(false);
    if (practice.finished && !this.song!.melody) {
      this.exercise = exerciseOf(this.song!, this.key);
      this.startRun();
      this.say(this.strings.newSet, BRIEF);
    } else if (practice.finished && this.goesRound) {
      this.practice = new Practice(practice.notes, this.stats);
      this.tried.clear();
      staff.highlight(0);
      this.showFigures();
    } else {
      staff.highlight(practice.index);
      if (practice.finished && this.song!.melody === ALL_NOTES) this.say(this.matches());
      else this.showFigures();
    }
  }

  /** After all notes: which ones the app did not hear right. */
  private matches() {
    const { tried, strings } = this;
    const { notes } = this.exercise;
    const count = tried.size; // fewer than all, if the player skipped some
    const missed = [...tried].flatMap(([index, played]) => (played === null ? [] : [{ index, played }]));
    if (missed.length === 0) return strings.allMatched(count);
    missed.sort((a, b) => a.index - b.index);
    const list = missed
      .slice(0, 5)
      .map(({ index, played }) => strings.mistake(this.nameOf(notes[index].midi), this.nameOf(played)));
    if (missed.length > list.length) list.push(strings.more(missed.length - list.length));
    return strings.someMatched(count - missed.length, count, list.join(', '));
  }

  // Playback. There is one place in the song, which is the highlighted note:
  // playing starts there, and pausing leaves it at the note last heard.

  private setPlaying(note: number | null) {
    this.playingNote = note;
    const playing = note !== null;
    ui.play.setAttribute('aria-pressed', String(playing));
    this.piano.setEnabled(!playing);
    this.setPaused(false);
  }

  /** Pause stays pressed until the song goes on or starts over. At the start there is nothing to pause. */
  private setPaused(paused: boolean) {
    ui.pause.setAttribute('aria-pressed', String(paused));
    ui.pause.disabled = !paused && !this.playing;
  }

  play() {
    if (this.playing || this.calibrator || !this.song) return;
    this.playFrom(this.practice.finished ? 0 : this.practice.index);
  }

  /** A song shows its keys as it sounds. Random notes keep them hidden, as they are the answers. */
  private get showsKeys() {
    return this.song!.melody !== null;
  }

  /** A note on the sheet was clicked. A song that plays goes on from there; otherwise only that note sounds, and is asked for. */
  private goTo(index: number) {
    const { practice } = this;
    if (this.calibrator || !this.song) return;
    // The note already asked for stays as it is, or a second try at it would count again.
    if (index !== practice.index) practice.moveTo(index);
    if (this.playing) {
      this.audio.stopSequence();
      this.playFrom(index);
    } else {
      this.microphone.ignore(SAMPLE_FADED);
      const { midi } = practice.notes[index];
      void this.audio.playNote(midi, SAMPLE);
      if (this.showsKeys) this.piano.light(midi, SAMPLE);
      else this.piano.clear();
      this.staff.highlight(index);
      this.showFigures();
    }
  }

  private playFrom(from: number) {
    const { piano, staff } = this;
    const { notes } = this.exercise;
    const { showsKeys } = this;
    this.showFigures();
    piano.clear();
    this.setPlaying(from);
    staff.highlight(from);
    void this.audio.playSequence(notes, from, {
      onNote: (index) => {
        this.playingNote = index;
        staff.highlight(index);
        if (showsKeys) piano.hold(notes[index].midi);
      },
      onRelease: (index) => piano.release(notes[index].midi),
      goesRound: () => this.settings.repeat,
      onEnd: () => this.endPlayback(),
    });
  }

  pause() {
    if (this.playingNote === null) return;
    this.practice.moveTo(this.playingNote);
    this.stopPlayback();
    this.setPaused(true);
    // The note stays framed, and its key lit, until the player goes on.
    if (this.showsKeys) this.piano.hold(this.practice.notes[this.practice.index].midi);
    this.showFigures();
  }

  private restart() {
    if (!this.song) return;
    this.stats.clear();
    this.begin();
  }

  private stopPlayback() {
    this.setPaused(false);
    if (!this.playing) return;
    this.audio.stopSequence();
    this.endPlayback();
  }

  /** Back to the note to practise. After playing to the end, that is where it started. */
  private endPlayback() {
    this.setPlaying(null);
    this.microphone.ignore();
    this.piano.clear();
    this.staff.highlight(this.practice.index);
  }

  // The real piano

  private showListening(value: boolean) {
    this.listening = value;
    ui.listen.setAttribute('aria-pressed', String(value));
    // A piano that sends its keys has no sound to record, but can sound here.
    ui.sound.hidden = !(value && this.microphone.exact);
    ui.record.hidden = !ui.sound.hidden;
  }

  /** Turn the microphone on. False if that failed; the player is told why. */
  private async startListening(quietly = false): Promise<boolean> {
    if (this.listening) return true;
    ui.listen.disabled = true;
    try {
      this.heardThrough = this.wanted;
      await this.microphone.start(this.wanted, this.pro);
      this.showListening(true);
      return true;
    } catch (error) {
      if (!(error instanceof MicrophoneError)) throw error;
      if (!quietly) this.notice(this.strings.microphone[error.problem]);
      return false;
    } finally {
      ui.listen.disabled = false;
    }
  }

  /** Listen to a piano on a cable without saying so if there is none. */
  async hearPiano(): Promise<boolean> {
    if (this.listening) return this.microphone.exact;
    if (!('requestMIDIAccess' in navigator)) return false;
    return this.startListening(true);
  }

  private async toggleListening() {
    if (this.listening) {
      void this.stopRecording();
      this.microphone.stop();
      this.showListening(false);
      if (this.calibrator) this.begin();
      return;
    }
    const started = await this.startListening();
    if (!started || !this.song || this.calibration || this.playing) return;
    this.say(this.microphone.exact ? this.strings.exactKeys : this.strings.calibrateTip, LONGER);
  }

  /** The note the player is asked for, if any. */
  private get asked(): number | undefined {
    if (!this.song || this.playing || this.isBehind || this.calibrator) return undefined;
    return this.practice.awaited;
  }

  /** Record the song from its first note, together with what the app hears. */
  private async toggleRecording() {
    if (this.recorder) {
      await this.stopRecording();
      return;
    }
    if (!(await this.startListening()) || !this.song || this.recorder) return;
    if (this.microphone.exact) {
      this.say(this.strings.exactKeys, LONGER);
      return;
    }
    this.begin();
    // Start afresh, so that the recording holds all that the recogniser went by.
    this.microphone.useCalibration(this.calibration);
    const { tempo, metronome } = this.settings;
    this.recorder = new Recorder(this.microphone.sampleRate!, {
      date: new Date().toISOString(),
      song: this.song.id,
      key: this.key.id,
      tempo,
      metronome,
      device: navigator.userAgent,
      piano: this.pianos.chosen.kind,
      source: this.source,
      calibration: this.calibration,
      notes: this.exercise.notes,
    });
    ui.record.setAttribute('aria-pressed', 'true');
    this.say(this.strings.recording, LONGER);
  }

  private async stopRecording() {
    const { recorder, song } = this;
    if (!recorder || !song) return;
    this.recorder = null;
    ui.record.setAttribute('aria-pressed', 'false');
    const { saved, downloaded } = this.strings;
    const where = await saveRecording(recorder.finish(), song.id);
    this.notice(where === 'saved' ? saved : downloaded);
  }

  /** Go through all keys of the chosen piano. A song must be open. */
  async startCalibration() {
    if (this.calibrator) this.begin();
    void this.stopRecording();
    if (!(await this.startListening()) || !this.song) return;
    if (this.microphone.exact) {
      this.say(this.strings.exactKeys, LONGER);
      return;
    }
    this.stopPlayback();
    this.audio.setPulse(null); // the room should be quiet
    const key = keyById('C-major');
    const allNotes = melodyExercise(ALL_NOTES, key);
    this.calibrator = new Calibrator(allNotes.notes.map((n) => n.midi));
    this.microphone.expectAnyTuning();
    this.staff.show(allNotes, key);
    ui.staff.classList.add('is-locked');
    ui.play.disabled = ui.restart.disabled = ui.forward.disabled = ui.backward.disabled = ui.repeat.disabled = true;
    this.askForKey(this.calibrator, this.source === 'microphone' ? this.strings.quietRoom : '');
  }

  /** Nothing is tested here, so the key is named and lit. */
  private askForKey({ index, expected, notes }: Calibrator, note = '') {
    if (expected === undefined) return;
    this.piano.clear();
    this.piano.hold(expected);
    this.staff.highlight(index);
    this.say(`${note} ${this.strings.playKey(this.nameOf(expected), index + 1, notes.length)}`.trim());
  }

  private calibrateKey(calibrator: Calibrator, heard: Heard) {
    if (calibrator.hear(heard)) this.nextCalibrationKey(calibrator);
    else this.askForKey(calibrator, this.strings.soundedLike(this.nameOf(heard.midi)));
  }

  private nextCalibrationKey(calibrator: Calibrator) {
    if (calibrator.expected !== undefined) {
      this.askForKey(calibrator);
      return;
    }
    const { result, offset } = calibrator;
    if (!result) {
      this.begin();
      this.say(this.strings.tooFew(FEWEST), LONGER);
      return;
    }
    this.pianos.calibrate(result);
    this.begin();
    const cents = Math.round(offset * 100);
    const { inTune, offTune } = this.strings;
    this.say(Math.abs(cents) < 5 ? inTune : offTune(Math.abs(cents), cents > 0), LONGER);
  }

  private endCalibration() {
    if (!this.calibrator) return;
    this.calibrator = null;
    ui.staff.classList.remove('is-locked');
    this.microphone.useCalibration(this.calibration);
    ui.play.disabled = ui.restart.disabled = ui.forward.disabled = ui.backward.disabled = ui.repeat.disabled = false;
  }

  private togglePiano() {
    this.piano.hidden = !this.piano.hidden;
    ui.togglePiano.setAttribute('aria-expanded', String(!this.piano.hidden));
    document.body.classList.toggle('piano-hidden', this.piano.hidden);
    this.relabel();
    this.staff.follow();
  }
}
