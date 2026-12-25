import type { Audio } from './audio';
import { Calibrator, FEWEST } from './calibration';
import { Clock, type Time } from './clock';
import { countInto, showCount } from './count-in';
import { keysForMelody, melodyExercise, type Exercise } from './exercises';
import { Listener, type Follower, type Mark } from './follow';
import { STRINGS } from './i18n';
import { ALL_NOTES } from './melodies';
import { showStar } from './menu';
import { clicksBetween, pulseOf } from './metronome';
import { ICONS } from './icons';
import type { Source } from './inputs';
import { Microphone, MicrophoneError } from './microphone';
import type { SongPage } from './mini-player';
import { Piano } from './piano';
import { hardest, Performance, review, timed } from './perform';
import type { Pianos } from './pianos';
import type { Heard } from './pitch';
import { insteadName, keyNameOf } from './note-names';
import { Practice, Stats } from './practice';
import { Recorder, saveRecording } from './recorder';
import { ResultView } from './result-view';
import type { ScaleMenu } from './scale-menu';
import type { Settings } from './settings';
import { exerciseOf, keyOf, nextSong, originOf, previousSong, titleOf, type Song } from './songs';
import { Staff, type NoteResult } from './staff';
import { keyById, KEYS, type Key } from './theory';
import { fitTitle } from './title';
import { barsOf, partsOfTune } from './tune';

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
  practice: $('basic-practice'),
  countIn: $('basic-count-in'),
  message: $('message'),
  forward: $<HTMLButtonElement>('forward'),
  backward: $<HTMLButtonElement>('backward'),
  next: $<HTMLButtonElement>('next'),
  skip: $<HTMLButtonElement>('skip'),
  cancel: $<HTMLButtonElement>('cancel'),
  togglePiano: $<HTMLButtonElement>('toggle-piano'),
};

/**
 * Whether the panel shows the notes right at the first attempt, the accuracy and
 * the streak, as it once did, instead of the ways to practise. They are still counted.
 */
const SHOWS_FIGURES: boolean = false;

/** How long a passing message covers the middle of the panel, in ms. */
const BRIEF = 2500;
const LONGER = 6000;

/**
 * A clicked note sounds this long, in seconds, and the microphone waits until it
 * has faded: it is the very note asked for, so it would count as the player's.
 */
const SAMPLE = 0.8;
const SAMPLE_FADED = 1.3;
/** The microphone knows a note this long after it was struck, in seconds. */
const HEARD_LATE = 0.08;
/** A performance goes on this long after the end, in seconds. */
const WAIT_AT_END = 0.5;
/** Beats of the count-in where there are no bars. */
const COUNT = 4;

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
  /** The newest first attempt at each note, whether it was right or what was played instead. */
  private tried = new Map<number, Mark>();
  /** Follows the player in free play from the current place on. */
  private follower: Follower | null = null;
  /** The player performs the song. It keeps the tempo and does not sound by itself. */
  performing = false;
  /** What was struck in the last performance. Its marks stay until something else begins. */
  private performance: Performance | null = null;
  /** Where the performance began, to go back to after it. */
  private began = 0;
  private readonly clock = new Clock($('basic-time'));
  private readonly result = new ResultView($('basic-result'), {
    onAgain: () => this.playFrom(this.began),
    onPractise: (bar) => {
      const from = barsOf(this.exercise)[bar];
      this.practise('correct');
      this.practice.moveTo(this.exercise.notes.findIndex(({ start }) => start >= from - 0.001));
      this.staff.highlight(this.practice.index);
    },
    onClose: () => this.closeResult(),
  });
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
    ui.practice.addEventListener('click', ({ target }) => {
      const practice = (target as Element).closest<HTMLElement>('[data-practice]')?.dataset.practice;
      if (practice && practice !== settings.practice) this.practise(practice as Settings['practice']);
    });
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
    if (this.song) this.forget();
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
    this.forget();
    this.piano.clear();
    this.audio.setPulse(null);
    this.song = null;
  }

  /** Update everything that is written in the player's language or shows a setting. */
  relabel() {
    const { song, settings, strings } = this;
    ui.togglePiano.textContent = this.piano.hidden ? strings.show : strings.hide;
    ui.togglePiano.ariaLabel = this.piano.hidden ? strings.showPiano : strings.hidePiano;
    this.showPractice();
    this.showRepeat();
    if (!song) return;
    this.showResults();
    this.result.relabel(settings.language);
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
    this.forget();
    this.practice = new Practice(this.exercise.notes, this.stats);
    this.follow();
    this.staff.show(this.exercise, this.key);
    this.staff.highlight(0);
  }

  // The middle of the panel: the ways to practise, or a message in their place.

  private showFigures() {
    window.clearTimeout(this.messageTimer);
    ui.score.textContent = `${this.stats.correct}/${this.stats.total}`;
    ui.percent.textContent = this.stats.percent === null ? '–' : `${this.stats.percent}%`;
    ui.streak.textContent = String(this.stats.streak);
    ui.figures.hidden = !SHOWS_FIGURES;
    ui.practice.hidden = SHOWS_FIGURES;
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
    if (this.playing && !this.performing) return;
    this.microphone.ignore();
    void this.audio.tap(midi);
    if (this.calibrator) return;
    this.judge(midi);
  }

  /** A note on the real piano counts like a click, but does not sound here. */
  private hearKey(heard: Heard) {
    if (!this.song || (this.playing && !this.performing) || this.isBehind) return;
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
    const missed = this.settings.practice === 'correct' && practice === this.practice && practice.catchUp();
    if (!missed) return;
    const mark = this.tried.get(index);
    const instead: Mark = { right: false, played: mark?.right === false ? mark.played : midi };
    for (let i = index; i < practice.index; i++) this.tried.set(i, i < index + missed.length ? instead : { right: true });
    piano.clear();
    this.goOn();
    if (piano.isHeld(midi)) piano.showCorrect(midi);
    if (!practice.finished) this.say(strings.notHeard(missed.map((m) => this.nameOf(m)).join(', ')), BRIEF);
  }

  /** `heard` tells the player what the microphone made of a wrong note. */
  private judge(midi: number, heard?: string) {
    const { piano, staff, practice, settings } = this;
    if (this.performing) {
      this.keepTime(midi, heard !== undefined && !this.microphone.exact);
      return;
    }
    this.clock.hide();
    if (settings.practice === 'perform') {
      if (!piano.hidden) piano.showPressed(midi);
      return;
    }
    if (settings.practice === 'free') {
      this.listenTo(midi);
      return;
    }
    const { index, attempted } = practice;
    const answer = practice.answer(midi, performance.now() / 1000);
    if (!answer) {
      if (!piano.hidden) piano.showPressed(midi);
      return;
    }
    if (!attempted) this.tried.set(index, answer.correct ? { right: true } : { right: false, played: midi });
    if (!answer.correct) {
      if (piano.hidden) staff.showWrong();
      else piano.showWrong(midi, answer.expected);
      this.showResults();
      if (heard && piano.hidden) this.say(`${heard} ${this.strings.tryAgain}`, BRIEF);
      else if (heard && SHOWS_FIGURES) this.say(heard, BRIEF);
      else this.showFigures();
      return;
    }

    this.goOn();
    if (!piano.hidden) piano.showCorrect(midi);
  }

  /** Free play: goes on whatever is played. */
  private listenTo(midi: number) {
    const { follower, piano, practice } = this;
    if (!follower || practice.finished) {
      if (!piano.hidden) piano.showPressed(midi);
      return;
    }
    const right = follower.strike(midi, performance.now()) !== null;
    practice.moveTo(follower.next?.chord ?? practice.notes.length);
    this.goOn();
    if (piano.hidden) return;
    if (right) piano.showCorrect(midi);
    else piano.showWrong(midi);
  }

  private practise(practice: Settings['practice']) {
    // Playing by itself is no performance, nor the other way round.
    if (this.playing && (practice === 'perform' || this.settings.practice === 'perform')) this.stopPlayback();
    this.settings.practice = practice;
    this.onChange();
    this.showPractice();
    if (!this.song) return;
    this.forget();
    this.practice.moveTo(this.practice.index);
    this.follow();
    this.showResults();
    if (!this.playing) this.staff.highlight(this.practice.index);
    this.showFigures();
  }

  private showPractice() {
    for (const button of ui.practice.querySelectorAll('button')) {
      button.ariaPressed = String(button.dataset.practice === this.settings.practice);
    }
  }

  /** Free play goes on from the current place. What was marked so far stays. */
  private follow() {
    for (const [index, mark] of this.marks) this.tried.set(index, mark);
    const { notes, index } = this.practice;
    this.follower = this.settings.practice === 'free' ? new Listener(notes.map(({ midi }) => [midi]), index) : null;
  }

  /** What was played right or wrong since the player began to be followed, by note. */
  private get marks(): Map<number, Mark> {
    const { marks } = this.performance?.read() ?? this.follower ?? {};
    return new Map([...(marks ?? [])].map(([place, mark]) => [Number(place.split(':')[0]), mark]));
  }

  private showResults() {
    const { exercise, key, performance, settings } = this;
    const results = new Map<number, NoteResult>();
    for (const [index, { right, played }] of new Map([...this.tried, ...this.marks])) {
      const name = played === undefined ? undefined : insteadName(played, exercise.notes[index].midi, key.signature, settings.language);
      results.set(index, { right, played: name });
    }
    for (const [index, late] of performance?.timing ?? []) {
      const outcome = timed(late);
      if (outcome !== 'onTime') results.set(index, { ...results.get(index)!, off: outcome });
    }
    this.staff.showResults(results);
  }

  private forget() {
    this.closeResult();
    this.performance = null;
    this.follower = null;
    this.tried.clear();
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
      // What was marked stays until it is played again.
      this.practice = new Practice(practice.notes, this.stats);
      this.follow();
      this.showResults();
      staff.highlight(0);
      this.showFigures();
    } else {
      this.showResults();
      staff.highlight(practice.index);
      if (practice.finished && this.song!.melody === ALL_NOTES && this.settings.practice === 'correct') this.say(this.matches());
      else this.showFigures();
    }
  }

  /** After all notes: which ones the app did not hear right. */
  private matches() {
    const { tried, strings } = this;
    const { notes } = this.exercise;
    const count = tried.size; // fewer than all, if the player skipped some
    const missed = [...tried].flatMap(([index, { played }]) => (played === undefined ? [] : [{ index, played }]));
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
    this.piano.setEnabled(!playing || this.performing);
    this.setPaused(false);
  }

  /** Pause stays pressed until the song goes on or starts over. At the start there is nothing to pause. */
  private setPaused(paused: boolean) {
    ui.pause.setAttribute('aria-pressed', String(paused));
    ui.pause.disabled = !paused && !this.playing;
    if (this.playing && !this.performing) this.clock.run(() => this.time);
    else this.clock.hide();
  }

  /** How far the song has come. */
  private get time(): Time {
    const { audio, exercise, practice, settings } = this;
    const { notes } = exercise;
    const last = notes.at(-1)!;
    const whole = last.start + last.length;
    const heard = this.playing ? audio.heard : null;
    const place = this.playingNote ?? practice.index;
    return { done: heard?.at ?? notes[place]?.start ?? whole, whole, quarter: heard?.quarter ?? 60 / settings.tempo };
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
    this.closeResult();
    // The note already asked for stays as it is, or a second try at it would count again.
    if (index !== practice.index) {
      practice.moveTo(index);
      if (!this.performance) this.follow();
    }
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
      if (this.clock.shown) this.clock.show(this.time);
    }
  }

  private playFrom(from: number) {
    const { piano, staff } = this;
    const { notes } = this.exercise;
    const { showsKeys } = this;
    this.closeResult();
    if (this.settings.practice === 'perform' && !this.isBehind) {
      this.perform(from);
      return;
    }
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

  /** The player plays the song in tempo. */
  private perform(from: number) {
    const { exercise, audio, piano, staff, settings } = this;
    const { notes } = exercise;
    this.stopPlayback();
    this.forget();
    this.showResults();
    this.showFigures();
    this.began = from;
    this.practice.moveTo(from);
    const performance = new Performance(notes.map(({ start, midi }) => ({ start, keys: [midi] })), from);
    this.performance = performance;
    this.performing = true;
    piano.clear();
    this.setPlaying(from);
    staff.highlight(from);
    const pulse = pulseOf(exercise);
    const place = notes[from].start;
    const end = notes.at(-1)!.start + notes.at(-1)!.length;
    const countIn = countInto(place, barsOf(exercise), { beat: pulse.beat, bar: pulse.bar || COUNT * pulse.beat });
    const beats = Math.max(...countIn.map(({ number }) => number));
    showCount(ui.countIn, 0, beats);
    void audio.playScore({
      notes: [],
      clicks: clicksBetween(pulse, place, end),
      countIn,
      places: notes.slice(from).map(({ start }) => start),
      from: place,
      // The last note may be struck a little late.
      end: end + (WAIT_AT_END * settings.tempo) / 60,
      onCount: (index) => showCount(ui.countIn, countIn[index].number, beats),
      onNotes: () => {},
      onRelease: () => {},
      onPlace: (time) => {
        ui.countIn.hidden = true;
        this.reach();
        this.playingNote = notes.findLastIndex(({ start }) => start <= time + 0.001);
        staff.highlight(this.playingNote);
        this.showResults();
      },
      onEnd: () => {
        performance.reach(Infinity, 1);
        this.endPerformance();
      },
    });
  }

  /** What was not played by now is left out. */
  private reach() {
    const { heard } = this.audio;
    if (heard) this.performance?.reach(heard.at, heard.quarter);
  }

  /** A key was struck during the performance. `late` if it was only heard, which takes a moment. */
  private keepTime(midi: number, late: boolean) {
    const { piano, performance } = this;
    const { heard } = this.audio;
    const at = heard && heard.at - (late ? HEARD_LATE / heard.quarter : 0);
    const index = heard && performance ? performance.strike(midi, at!, heard.quarter) : undefined;
    this.showResults();
    if (piano.hidden) return;
    if (index === undefined) piano.showPressed(midi);
    else if (index === null) piano.showWrong(midi);
    else piano.showCorrect(midi);
  }

  /** At the end, or where the player stopped. */
  private endPerformance() {
    const { performance, exercise, key, settings, staff } = this;
    this.reach();
    this.stopPlayback();
    this.showResults();
    if (!performance || performance.empty) return;
    const rated = review(performance, partsOfTune(exercise, key.signature));
    // Stopped before the first note was over.
    if (rated.total === null) return;
    staff.highlight(-1);
    this.result.open({ review: rated, bpm: settings.tempo, hand: undefined, hardest: exercise.meter ? hardest(rated.bars) : [] }, settings.language);
  }

  private closeResult() {
    if (!this.result.isOpen) return;
    this.result.close();
    this.staff.highlight(this.practice.index);
  }

  pause() {
    if (this.playingNote === null) return;
    if (this.performing) {
      this.endPerformance();
      return;
    }
    const { time } = this;
    this.practice.moveTo(this.playingNote);
    this.follow();
    this.stopPlayback();
    this.setPaused(true);
    this.clock.show(time);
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
    this.performing = false;
    ui.countIn.hidden = true;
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
    if (this.performing) return this.exercise.notes[this.playingNote!].midi;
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
    this.forget();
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
