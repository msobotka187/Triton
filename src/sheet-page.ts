import type { Audio, Passage } from './audio';
import { BarLine } from './bar-line';
import { Clock, type Time } from './clock';
import { countInto, showCount } from './count-in';
import { Dial } from './dial';
import type { Drawing } from './drawings';
import { drawSheet, timeSheet } from './engrave';
import { keysForMelody } from './exercises';
import { fadeEdges } from './fade';
import { Corrector, Listener, spot, type Follower, type Mark } from './follow';
import { STRINGS } from './i18n';
import { pulseAt, type Pulse } from './metronome';
import type { SongPage } from './mini-player';
import { toMusicXml } from './musicxml';
import { insteadName, namesIn, withRoom, type Name } from './note-names';
import { Piano, rangeFor } from './piano';
import { gradeOf, hardest, Performance, review, timed, type Review } from './perform';
import { partsOf, rate, type Parts } from './rating';
import { RatingView } from './rating-view';
import { ResultView } from './result-view';
import { metersOf, signaturesOf, type Score, type ScoreNote } from './score';
import type { ScaleMenu } from './scale-menu';
import { spanOf, type Section, type Span } from './section';
import { SHEET_TEMPO, type Settings } from './settings';
import { SheetView, type Hand, type Result } from './sheet-view';
import { SheetZoom } from './sheet-zoom';
import type { Music, Sheets } from './sheets';
import { addressOf, exerciseOf, keyOf, nextSong, originOf, previousSong, songOf, songsIn, titleOf, type Song } from './songs';
import { keysOfMode, type Key } from './theory';
import { fitTitle } from './title';
import { inScale } from './transpose';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const ui = {
  title: $('title'),
  origin: $('origin'),
  edit: $<HTMLButtonElement>('edit-sheet'),
  area: $('own-sheet'),
  staves: $('own-staves'),
  note: $('own-note'),
  bars: $('bars'),
  play: $<HTMLButtonElement>('own-play'),
  pause: $<HTMLButtonElement>('own-pause'),
  restart: $<HTMLButtonElement>('own-restart'),
  forward: $<HTMLButtonElement>('own-forward'),
  repeat: $<HTMLButtonElement>('own-repeat'),
  backward: $<HTMLButtonElement>('own-backward'),
  hands: $('hands'),
  practice: $('practice'),
  message: $('own-message'),
  countIn: $('count-in'),
  togglePiano: $<HTMLButtonElement>('own-toggle-piano'),
};

/** Wait this long, in ms, after the last change of width before drawing again. */
const SETTLE = 200;
/** Built-in songs are drawn this much larger than whole sheets. */
const MELODY = 1.8;
/** The widest line of a built-in song at full size, in px. */
const LONGEST_LINE = 1600;
/** From this width on, in px, such a line is still easy to read. */
const WIDE = 640;
/** A message covers the choice of hands this long, in ms. */
const MESSAGE = 6000;
/** Playback starts over this long after the last change of the section, in ms. */
const CHOSEN = 300;
/** A clicked note sounds this long, in seconds. */
const SAMPLE = 0.9;
/** A performance goes on this long after the end, in seconds. */
const WAIT_AT_END = 0.5;
/** Differences in time that are only rounding, in quarter notes. */
const NOTHING = 0.001;

const within = ({ start, end }: Span, place: number) => place > start - NOTHING && place < end - NOTHING;

/** Notes that are struck together. */
interface Chord {
  start: number;
  notes: ScoreNote[];
}

interface Resume {
  place: number;
  hand: Hand | null;
  speed: number;
}

/** Pro mode: the page that shows a whole sheet, plays it with both hands and follows the player. */
export class SheetPage implements SongPage {
  private song: Song | null = null;
  /** As it was written, and in the scale the player chose. */
  private music: Music | null = null;
  private xml = '';
  private key: { key: Key; written?: Key; all: readonly Key[] } | null = null;
  /** What the player wrote and drew on it in the editor. */
  private names: ReadonlyMap<string, Name> = new Map();
  private drawings: readonly Drawing[] = [];
  /** Null until it is worked out, a moment after the sheet shows. */
  private score: Score | null = null;
  private drawnWidth = 0;
  /** Identifies the current drawing, so one that is no longer wanted is dropped. */
  private run = 0;
  private timer = 0;
  private messageTimer = 0;
  /** Null for both. */
  private hand: Hand | null = null;
  /** Where the player is in the piece, in quarter notes. */
  private place = 0;
  playing = false;
  /** The player performs the piece. It keeps the tempo and does not sound by itself. */
  performing = false;
  /** What was struck in the last performance. Its marks stay until something else begins. */
  private performance: Performance | null = null;
  behind = false;
  /** How fast it is played: 1 is as written. */
  private speed = 1;
  /** Where to go on once the sheet is there in another scale. */
  private resume: Resume | undefined;
  /** Where playing began, to go back to after the end. */
  private began = 0;
  private readonly sounding = new Set<ScoreNote>();
  /** The notes that sounded when the sheet was paused. They stay coloured until the player goes on. */
  private halted: readonly ScoreNote[] = [];
  /** The bars to repeat, or null for all. Only while the player wants repeating at all. */
  private section: Section | null = null;
  private sectionTimer = 0;
  private readonly clock = new Clock($('own-time'));
  /** What the chosen hand plays, in order. */
  private chords: Chord[] = [];
  /** Follows the player from the current place on, whenever the sheet is not playing. */
  private follower: Follower | null = null;
  /** What was played right or wrong before that, by the ids of the noteheads. */
  private trail = new Map<string, Mark & { note: ScoreNote }>();
  /** The same for the rating, by place in the piece, as repeated bars are rated each time. */
  private played = { marks: new Map<string, Mark>(), extras: new Map<number, readonly number[]>() };
  private parts: Parts | null = null;
  private readonly rating = new RatingView($('rating'));
  private readonly result = new ResultView($('result'), {
    onAgain: () => this.playFrom(this.began),
    onPractise: (bar) => {
      this.practise('correct');
      this.goToBar(bar);
    },
    onClose: () => this.closeResult(),
  });
  /** The key signature of every written bar. */
  private signatures: number[] = [];
  private meters: [number, number][] = [];
  private pulse: Pulse | null = null;
  private readonly view = new SheetView(ui.area, ui.staves, (bar, note) => this.pick(bar, note));
  private readonly zoom: SheetZoom;
  private readonly line: BarLine;
  private readonly dial: Dial;
  private readonly piano: Piano;

  constructor(
    private readonly settings: Settings,
    private readonly sheets: Sheets,
    private readonly audio: Audio,
    private readonly scales: ScaleMenu,
    private readonly events: {
      onScale(song: string, scale: string): void;
      /** The card of a sheet has another picture. */
      onOpening(): void;
      onPractice(practice: Settings['practice']): void;
      /** The player changed the tempo that built-in songs share. */
      onTempo(tempo: number): void;
      onNoteSize(size: number): void;
      onRepeat(repeat: boolean): void;
    },
  ) {
    fadeEdges(ui.area, ui.staves);
    this.piano = new Piano($('own-piano'), (midi) => {
      if (this.playing && !this.performing) return;
      void audio.tap(midi);
      this.judge(midi);
    });
    this.piano.hidden = true;
    this.line = new BarLine(
      ui.bars,
      (bar) => this.goToBar(bar),
      (bar, bars) => this.strings.barOf(bar + 1, bars),
      (section) => this.choose(section),
    );
    this.dial = new Dial($('own-tempo'), $('own-bpm'), SHEET_TEMPO, (tempo) => {
      const { bpm } = this.tempoHere;
      // The number is rounded, the original tempo need not be.
      this.setSpeed(tempo === Math.round(bpm) ? 1 : tempo / bpm);
      if (!this.song?.sheet) events.onTempo(tempo);
    });

    document.addEventListener('keydown', (event) => this.onKey(event));
    ui.edit.addEventListener('click', () => {
      location.hash = `#/edit/${this.song!.id}`;
    });
    ui.play.addEventListener('click', () => this.play());
    ui.pause.addEventListener('click', () => this.pause());
    ui.practice.addEventListener('click', ({ target }) => {
      const practice = (target as Element).closest<HTMLElement>('[data-practice]')?.dataset.practice;
      if (practice && practice !== settings.practice) this.practise(practice as Settings['practice']);
    });
    ui.restart.addEventListener('click', () => {
      this.stop();
      this.forget();
      this.moveTo(this.loop?.start ?? 0, true);
    });
    ui.repeat.addEventListener('click', () => {
      events.onRepeat(!settings.repeat);
      this.section = null;
      this.showSection();
    });
    ui.forward.addEventListener('click', () => location.replace(addressOf(this.beside(1)!)));
    ui.backward.addEventListener('click', () => location.replace(addressOf(this.beside(-1)!)));
    ui.hands.addEventListener('click', ({ target }) => {
      const hand = (target as Element).closest<HTMLElement>('[data-hand]')?.dataset.hand;
      if (hand) this.setHand(hand === 'both' ? null : (hand as Hand));
    });
    ui.togglePiano.addEventListener('click', () => {
      this.piano.hidden = !this.piano.hidden;
      this.relabel();
      this.view.goTo(this.barAt(this.place), true);
    });
    this.zoom = new SheetZoom({
      area: ui.area,
      host: ui.staves,
      get size() {
        return settings.noteSize;
      },
      set size(size) {
        events.onNoteSize(size);
      },
      redraw: () => void this.draw().catch(() => {}),
      follows: () => this.playing,
    });
    new ResizeObserver(() => {
      if (!this.xml || ui.area.clientWidth === this.drawnWidth) return;
      clearTimeout(this.timer);
      // If it fails, the sheet stays as it was drawn before.
      this.timer = window.setTimeout(() => void this.draw().catch(() => {}), SETTLE);
    }).observe(ui.area);
  }

  private get strings() {
    return STRINGS[this.settings.language];
  }

  async open(song: Song) {
    this.close();
    this.song = song;
    this.relabel();
    ui.edit.hidden = !song.sheet;
    this.showBeside();
    ui.hands.hidden = true;
    this.showPractice();
    ui.area.scrollTop = 0;
    this.showPlaying(false);
    this.line.show(0);
    this.say(this.strings.drawing);
    const { run } = this;
    try {
      const music = song.sheet ? await this.sheets.musicOf(song.id) : null;
      if (run !== this.run) return;
      this.music = music;
      this.drawings = music?.drawings ?? [];
      const score = await this.read(song);
      if (score) this.useScore(score);
    } catch {
      if (this.song === song && !this.view.count) this.say(this.strings.notDrawn);
    }
  }

  /** Draw the song in its scale and work out what to play. Null if that is no longer wanted. */
  private async read(song: Song): Promise<Score | null> {
    const xml = this.write(song);
    this.xml = xml;
    this.names = namesIn(xml);
    this.showScale();
    await this.draw();
    const score = await timeSheet(xml);
    return this.xml === xml ? score : null;
  }

  /** Only the notes change, so the place, the hand and the tempo stay. */
  private async setScale(id: string) {
    const { song, place, hand, speed } = this;
    if (!song || id === this.key?.key.id) return;
    if (this.score) this.resume = { place, hand, speed };
    this.stop();
    this.events.onScale(song.id, id);
    this.forget();
    this.score = this.parts = null;
    this.chords = [];
    this.view.mark([]);
    this.showPlaying(false);
    try {
      const score = await this.read(song);
      if (!score) return;
      this.useScore(score, this.resume);
      if (!song.sheet) return;
      await this.sheets.redraw(song.id);
      this.events.onOpening();
    } catch {
      if (this.song === song && !this.score) this.say(this.strings.notDrawn);
    }
  }

  private showScale() {
    const { key } = this;
    if (key) this.scales.show(key.all, key.key, this.settings.language, (id) => void this.setScale(id), key.written);
    else this.scales.hide();
  }

  get current() {
    return this.song;
  }

  beside(step: 1 | -1) {
    const { song, around } = this;
    return song && around.length > 1 ? (step > 0 ? nextSong : previousSong)(song, around) : null;
  }

  private showBeside() {
    ui.forward.disabled = ui.backward.disabled = !this.beside(1);
  }

  comeBack() {
    this.relabel();
    this.showBeside();
    this.view.goTo(this.barAt(this.place), true);
  }

  /** The next song in the menu. For who plays songs in Basic, only their own sheets are here. */
  private get around(): Song[] {
    const sheets = this.sheets.all.map(songOf);
    return this.settings.mode === 'pro' ? songsIn('all', [], sheets) : sheets;
  }

  private write(song: Song): string {
    const { scales } = this.settings;
    if (this.music) {
      const { xml, key, written } = inScale(this.music.xml, scales[song.id]);
      this.key = { key, written, all: keysOfMode(written.mode) };
      return xml;
    }
    const key = keyOf(song, scales);
    this.key = { key, all: keysForMelody(song.melody!) };
    return toMusicXml(exerciseOf(song, key), key);
  }

  close() {
    this.run++;
    clearTimeout(this.timer);
    if (!this.song) return;
    this.stop();
    this.notice('');
    this.song = null;
    this.music = null;
    this.key = null;
    this.resume = undefined;
    this.section = null;
    clearTimeout(this.sectionTimer);
    this.score = null;
    this.forget();
    this.parts = null;
    this.xml = '';
    this.place = 0;
    this.hand = null;
    this.view.clear();
    this.pulse = null;
    this.audio.setPulse(null);
    this.audio.setTempo(this.settings.tempo);
  }

  /** Update everything that is written in the player's language, or that they can edit. */
  relabel() {
    const { song, settings, strings, piano } = this;
    ui.togglePiano.textContent = piano.hidden ? strings.show : strings.hide;
    ui.togglePiano.ariaLabel = piano.hidden ? strings.showPiano : strings.hidePiano;
    ui.togglePiano.ariaExpanded = String(!piano.hidden);
    this.showSection();
    if (!song) return;
    ui.title.textContent = titleOf(song, settings.language);
    ui.origin.textContent = originOf(song, settings.language);
    this.showScale();
    fitTitle(ui.title);
    if (!this.score) {
      this.rating.show(null, settings.language, settings.practice === 'perform');
      return;
    }
    if (this.names.size && this.view.language !== settings.language) void this.draw().catch(() => {});
    this.line.goTo(this.barAt(this.place));
    this.showResults();
    this.result.relabel(settings.language);
  }

  private say(text: string) {
    ui.note.textContent = text;
    ui.note.hidden = !text;
  }

  /** Show a passing message in the panel, or nothing if there is no text. */
  notice(text: string) {
    clearTimeout(this.messageTimer);
    ui.message.textContent = text;
    if (text) this.messageTimer = window.setTimeout(() => this.notice(''), MESSAGE);
  }

  // Practising

  /** A key goes down on the real piano. While the sheet plays by itself, the player may play along without being judged. */
  press(midi: number) {
    this.piano.pressFreely(midi);
    if (!this.playing || this.performing) this.judge(midi);
  }

  letGo(midi: number) {
    this.piano.letGo(midi);
  }

  private judge(midi: number) {
    const { follower, piano, view, settings, chords } = this;
    this.leaveHalt();
    if (this.performing) {
      this.keepTime(midi);
      return;
    }
    this.hideTime();
    const asked = follower?.next;
    if (!follower || !this.score) {
      piano.showPressed(midi);
      return;
    }
    const chord = follower.strike(midi, performance.now());
    if (chord !== null) {
      piano.showCorrect(midi, this.isRight(midi, chords[chord].notes));
    } else if (settings.practice === 'correct' && asked) {
      piano.showWrong(midi, ...asked.keys);
      this.showResults();
      view.flashWrong();
      return;
    } else piano.showWrong(midi);
    const next = follower.next;
    const place = next ? chords[next.chord].start : this.score.end;
    const { loop } = this;
    if (loop && this.place < loop.end - NOTHING && place > loop.end - NOTHING && chords.some(({ start }) => within(loop, start))) {
      this.moveTo(loop.start);
      return;
    }
    this.place = place;
    this.showPlace();
  }

  /** What was played right or wrong, all told. */
  private get results() {
    const results = new Map(this.trail);
    for (const [spot, mark] of (this.performance?.read() ?? this.follower)?.marks ?? []) {
      const [chord, midi] = spot.split(':').map(Number);
      for (const note of this.chords[chord].notes) {
        if (note.midi === midi) for (const id of note.ids) results.set(id, { ...mark, note });
      }
    }
    return results;
  }

  private showResults() {
    const { language, practice } = this.settings;
    const off = this.offBeat;
    const shown = [...this.results].map(([id, { right, played, note }]): [string, Result] => {
      if (played === undefined) return [id, { right, off: off.get(id) }];
      const fifths = this.signatures[this.barAt(note.start)];
      // A tied note is struck only at its first head.
      return [id, { right, played: id === note.ids[0] ? insteadName(played, note.midi, fifths, language) : undefined, off: off.get(id) }];
    });
    this.view.showResults(new Map(shown));
    if (practice === 'perform') {
      const rated = this.performance && this.parts && review(this.performance, this.parts);
      this.rating.show(rated, language, true);
      this.line.grade(this.gradesOf(rated));
      return;
    }
    this.line.grade(null);
    const { marks, extras } = this.playedSoFar;
    const rated = this.parts && rate(this.parts, marks, extras, practice === 'correct');
    this.rating.show(rated, language);
  }

  /** Everything played up to now, the newest attempt at each place. */
  private get playedSoFar() {
    const { played, follower, chords } = this;
    if (!follower?.marks.size) return played;
    const marks = new Map(played.marks);
    const extras = new Map(played.extras);
    const again = new Set([...follower.marks.keys()].map((place) => Number(place.split(':')[0])));
    for (const chord of again) {
      for (const { midi } of chords[chord].notes) marks.delete(spot(chord, midi));
      extras.delete(chord);
    }
    for (const [place, mark] of follower.marks) marks.set(place, mark);
    for (const [chord, keys] of follower.extras) extras.set(chord, keys);
    return { marks, extras };
  }

  private forget() {
    this.closeResult();
    this.performance = null;
    this.follower = null;
    this.trail.clear();
    this.played = { marks: new Map(), extras: new Map() };
  }

  /** Follow the player from the current place on. What was marked so far stays. */
  private follow() {
    const { score, chords, settings } = this;
    if (!score) return;
    if (settings.practice === 'perform') {
      this.follower = null;
      return;
    }
    this.trail = this.results;
    this.played = this.playedSoFar;
    const keys = chords.map(({ notes }) => [...new Set(notes.map(({ midi }) => midi))]);
    const first = chords.findIndex(({ start }) => start >= this.place - NOTHING);
    const from = first < 0 ? chords.length : first;
    this.follower = settings.practice === 'free' ? new Listener(keys, from) : new Corrector(keys, from);
  }

  private practise(practice: Settings['practice']) {
    // Playing by itself is no performance, nor the other way round.
    if (this.playing && (practice === 'perform' || this.settings.practice === 'perform')) this.stop();
    this.events.onPractice(practice);
    this.showPractice();
    this.startAfresh();
  }

  /** The hand or the way of practising is another one, so the marks no longer hold. */
  private startAfresh() {
    this.leaveHalt();
    this.forget();
    this.chords = [];
    for (const note of this.score?.notes ?? []) {
      if (!this.plays(note)) continue;
      const chord = this.chords.at(-1);
      if (chord && note.start - chord.start < NOTHING) chord.notes.push(note);
      else this.chords.push({ start: note.start, notes: [note] });
    }
    const isRight = ({ ids }: ScoreNote) => this.view.handOf(ids[0]) === 'right';
    this.parts = this.score && partsOf(this.chords, isRight, this.score, this.signatures);
    if (!this.playing) this.follow();
    this.showPlace();
  }

  private showPractice() {
    for (const button of ui.practice.querySelectorAll('button')) {
      button.ariaPressed = String(button.dataset.practice === this.settings.practice);
    }
  }

  /** The notes to play next. */
  private get asked(): ScoreNote[] {
    if (this.settings.practice === 'perform') return this.due;
    const next = this.follower?.next;
    return next ? this.chords[next.chord].notes.filter(({ midi }) => next.keys.includes(midi)) : [];
  }

  private async draw() {
    const run = ++this.run;
    const width = ui.staves.clientWidth - 2 * parseFloat(getComputedStyle(ui.staves).paddingLeft);
    if (width <= 0) return;
    this.drawnWidth = ui.area.clientWidth;
    fitTitle(ui.title);
    // Staves as large as on paper on a wide window, and still readable on a phone.
    const paper = Math.min(46, Math.max(30, width / 28));
    // A single melody has room to be larger, on the same lines as in Basic. A phone is too narrow for those.
    const { noteSize } = this.settings;
    const fits = (width * 100) / LONGEST_LINE;
    const wide = !this.song!.sheet && width >= WIDE;
    const large = Math.min(paper * MELODY, wide ? fits : Infinity) * noteSize;
    const keepLines = wide && large <= fits;
    const pages = await drawSheet(withRoom(this.xml, this.settings.language), width, Math.round(this.song!.sheet ? paper * noteSize : large), keepLines);
    if (run !== this.run) return;
    this.zoom.replace(noteSize, () => {
      this.view.show(pages, { names: this.names, drawings: this.drawings, language: this.settings.language });
      this.say('');
      if (!this.score) return;
      this.view.setHand(this.hand);
      this.showSection();
      this.showPlace(true);
    });
  }

  // The place in the piece

  /** @param from where to go on, instead of the beginning */
  private useScore(score: Score, from?: Resume) {
    this.score = score;
    this.signatures = signaturesOf(this.xml);
    this.meters = metersOf(this.xml);
    const { song, view } = this;
    ui.hands.hidden = !view.hasLeftHand;
    const [low, high] = rangeFor(score.notes.map(({ midi }) => midi));
    this.piano.setRange(low, high);
    this.line.show(view.count);
    this.showSection();
    this.place = from?.place ?? 0;
    this.setHand(from?.hand ?? null);
    this.setSpeed(from?.speed ?? (song!.sheet ? 1 : this.settings.tempo / this.tempoHere.bpm));
    this.showPlaying(false);
    this.moveTo(this.place, true);
  }

  private setSpeed(speed: number) {
    this.speed = speed;
    const { bpm, beat } = this.score?.tempos[0] ?? this.tempoHere;
    this.audio.setTempo(bpm * beat * speed);
    this.showTempo();
  }

  /** The tempo that the sheet has at the current place. */
  private get tempoHere() {
    return this.score?.tempos.findLast(({ at }) => at <= this.place + NOTHING) ?? { bpm: SHEET_TEMPO.start, beat: 1 };
  }

  private showTempo() {
    // Built-in songs have no tempo of their own.
    this.dial.mark(this.song?.sheet ? Math.round(this.tempoHere.bpm) : null);
    this.dial.show(Math.round(this.tempoHere.bpm * this.speed));
  }

  /** The written bar at some time. */
  private barAt(time: number): number {
    return this.score?.bars.findLast(({ start }) => start <= time + NOTHING)?.written ?? 0;
  }

  private plays({ ids }: ScoreNote) {
    return this.hand === null || this.view.handOf(ids[0]) === this.hand;
  }

  /** Whether the right hand plays this key, alone or together with the left. */
  private isRight(key: number, notes: Iterable<ScoreNote>) {
    return [...notes].some(({ midi, ids }) => midi === key && this.view.handOf(ids[0]) === 'right');
  }

  /** The notes to strike at the current place. */
  private get notesHere() {
    return (this.score?.notes ?? []).filter(
      (note) => Math.abs(note.start - this.place) < NOTHING && this.plays(note),
    );
  }

  private moveTo(place: number, scroll = false) {
    this.leaveHalt();
    this.place = place;
    if (!this.playing) this.follow();
    this.showPlace(scroll);
    if (!this.playing && this.clock.shown) this.clock.show(this.time);
  }

  private showPlace(scroll = false) {
    const bar = this.barAt(this.place);
    this.showResults();
    this.showNotes();
    this.view.goTo(bar, scroll);
    this.line.goTo(bar);
    if (!this.score) return;
    this.showTempo();
    this.keepBeat();
  }

  /** Colour what sounds, what sounded when the sheet was paused, or else what to play next. */
  private showNotes() {
    const { playing, performing, sounding, halted } = this;
    this.view.mark(playing && !performing ? sounding : halted.length ? halted : this.asked);
  }

  /** The metronome clicks by itself while nothing plays, as the sheet wants it here. It stays even while that is the same. */
  private keepBeat() {
    const { bpm, beat } = this.tempoHere;
    const opening = this.score!.tempos[0] ?? this.tempoHere;
    const pulse = pulseAt(this.meters[this.barAt(this.place)] ?? [4, 4], bpm * beat, opening.bpm * opening.beat);
    if (pulse.beat === this.pulse?.beat && pulse.bar === this.pulse.bar) return;
    this.pulse = pulse;
    this.audio.setPulse(pulse);
  }

  /** The time that is nearest to the current place, as repeated bars come more than once. */
  private nearest(times: number[]): number | undefined {
    const far = (time: number) => Math.abs(time - this.place);
    return times.sort((a, b) => far(a) - far(b))[0];
  }

  /** The arrows go to the bar before or after, and to the one above or below. */
  private onKey(event: KeyboardEvent) {
    const { key, target, ctrlKey, metaKey, altKey, shiftKey } = event;
    if (!this.score || this.behind || !/^Arrow/.test(key) || ctrlKey || metaKey || altKey || shiftKey) return;
    // Those have a use for the arrows themselves.
    if (document.querySelector('dialog[open]') || (target as Element).closest('input, #own-tempo')) return;
    event.preventDefault();
    const { view, score } = this;
    const step = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
    const beside = key === 'ArrowLeft' || key === 'ArrowRight';
    const next = (from: number) => (beside ? from + step : view.across(from, step));
    let bar = next(this.barAt(this.place));
    // Past bars that are never played.
    while (bar !== undefined && bar >= 0 && bar < view.count && !score.bars.some(({ written }) => written === bar)) bar = next(bar);
    if (bar !== undefined && bar >= 0 && bar < view.count) this.goToBar(bar);
  }

  private goToBar(bar: number) {
    const start = this.nearest(this.score!.bars.filter(({ written }) => written === bar).map((b) => b.start));
    // A second ending can be left out by a sheet whose repeats are wrong.
    if (start === undefined) return;
    this.closeResult();
    this.piano.clear();
    this.moveTo(start, true);
    if (this.playing) this.playFrom(start);
  }

  /** A note was clicked. While playing, go on from it; otherwise it sounds, and playing would start there. */
  private pick(bar: number, id: string | null) {
    const { score } = this;
    if (!score) return;
    const start = this.nearest(score.notes.filter(({ ids }) => id && ids.includes(id)).map((note) => note.start));
    if (start === undefined) {
      this.goToBar(bar);
      return;
    }
    this.closeResult();
    this.moveTo(start);
    if (this.playing) {
      this.playFrom(start);
      return;
    }
    this.piano.clear();
    for (const { midi } of this.notesHere) {
      void this.audio.playNote(midi, SAMPLE);
      this.piano.hold(midi, SAMPLE, this.isRight(midi, this.notesHere));
    }
  }

  // Repeating

  /** The part that is played over and over, or null if nothing is. */
  private get loop(): Span | null {
    const { score, section, settings } = this;
    if (!score || !settings.repeat) return null;
    return section ? spanOf(score, section) : { start: 0, end: score.end };
  }

  /** The player marked the bars to repeat. */
  private choose(section: Section) {
    if (!this.score) return;
    const whole = section[0] === 0 && section[1] === this.view.count - 1;
    this.section = whole ? null : section;
    this.showSection();
    clearTimeout(this.sectionTimer);
    this.sectionTimer = window.setTimeout(() => {
      const { loop, place } = this;
      if (!loop) return;
      const start = within(loop, place) ? place : loop.start;
      if (this.playing) this.playFrom(start);
      else if (start !== place) {
        this.closeResult();
        this.piano.clear();
        this.moveTo(start, true);
      }
    }, CHOSEN);
  }

  private showSection() {
    const { section, settings, view, score } = this;
    ui.repeat.ariaPressed = String(settings.repeat);
    this.line.mark(settings.repeat && score ? (section ?? [0, view.count - 1]) : null);
    view.markSection(settings.repeat ? section : null);
  }

  // Playback

  private setHand(hand: Hand | null) {
    this.hand = hand;
    for (const button of ui.hands.querySelectorAll('button')) {
      button.ariaPressed = String(button.dataset.hand === (hand ?? 'both'));
    }
    this.view.setHand(hand);
    this.startAfresh();
    if (this.playing) this.playFrom(this.place);
  }

  private showPlaying(playing: boolean, paused = false) {
    this.playing = playing;
    ui.play.ariaPressed = String(playing);
    ui.play.disabled = ui.restart.disabled = !this.score;
    ui.pause.ariaPressed = String(paused);
    ui.pause.disabled = !playing && !paused;
    this.piano.setEnabled(!playing || this.performing);
    if (playing && !this.performing) this.clock.run(() => this.time);
    else this.hideTime();
  }

  private get time(): Time {
    return this.timeAt((this.playing ? this.audio.heard?.at : undefined) ?? this.place);
  }

  /** How far a place is, in the part that is repeated or in the whole sheet. Fills the box of its bar as well. */
  private timeAt(place: number): Time {
    const { line, loop, speed } = this;
    const { bars, end, tempos } = this.score!;
    const { bpm, beat } = tempos[0] ?? this.tempoHere;
    const at = Math.max(0, Math.min(end, place));
    const i = Math.max(0, bars.findLastIndex(({ start }) => start <= at + NOTHING));
    line.fill(bars[i].written, (at - bars[i].start) / ((bars[i + 1]?.start ?? end) - bars[i].start || 1));
    const span = loop && within(loop, at) ? loop : { start: 0, end };
    return { done: at - span.start, whole: span.end - span.start, quarter: 60 / (bpm * beat * speed) };
  }

  private hideTime() {
    this.clock.hide();
    this.line.fill(0, null);
  }

  /** What the sheet itself plays from one place to another. Notes do not sound beyond the end. */
  private passage(from: number, end: number, ofPlayer = true): Passage<ScoreNote> {
    const { notes, clicks, bars, tempos } = this.score!;
    const here = (at: number) => at >= from - NOTHING && at < end - NOTHING;
    return {
      notes: notes
        .filter((note) => here(note.start) && this.plays(note) === ofPlayer)
        .map((note) => (note.start + note.length > end ? { ...note, length: end - note.start } : note)),
      clicks: clicks.filter(({ at }) => here(at)),
      places: [...new Set([...bars.map(({ start }) => start), ...tempos.map(({ at }) => at)])].filter(here).sort((a, b) => a - b),
      from,
      end,
    };
  }

  private playFrom(place: number) {
    const { score, audio, piano, sounding } = this;
    if (!score) return;
    if (this.settings.practice === 'perform' && !this.behind) {
      this.perform(place);
      return;
    }
    if (this.playing) audio.stopSequence();
    else this.began = place;
    sounding.clear();
    piano.clear();
    this.showPlaying(true);
    this.moveTo(place);
    const { loop } = this;
    let end = loop && place < loop.end - NOTHING ? loop.end : score.end;
    void audio.playScore({
      ...this.passage(place, end),
      next: () => {
        const { loop } = this;
        const from = loop ? loop.start : end;
        if (!loop && end > score.end - NOTHING) return null;
        end = loop ? loop.end : score.end;
        return this.passage(from, end);
      },
      onNotes: (notes) => {
        for (const note of notes) {
          // Held notes of one chord can end a little after the next begins.
          sounding.add(note as ScoreNote);
          piano.hold(note.midi, undefined, this.isRight(note.midi, sounding));
        }
        this.moveTo(notes[0].start);
      },
      onRelease: (note) => {
        sounding.delete(note as ScoreNote);
        // The other hand may still hold the same key.
        if (![...sounding].some(({ midi }) => midi === note.midi)) piano.release(note.midi);
        else piano.hold(note.midi, undefined, this.isRight(note.midi, sounding));
        this.view.mark(sounding);
      },
      onPlace: (time) => this.moveTo(time),
      onEnd: () => {
        this.stop();
        this.moveTo(this.began, true);
      },
    });
  }

  // Performing

  /** What the chosen hand should strike now and has not yet, or where it would begin. */
  private get due(): ScoreNote[] {
    const { chords, place, performance } = this;
    if (this.result.isOpen) return [];
    if (!this.performing) return chords.find(({ start }) => start >= place - NOTHING)?.notes ?? [];
    const now = chords.findLastIndex(({ start }) => start <= place + NOTHING);
    const marks = performance?.read().marks;
    return chords[now]?.notes.filter(({ midi }) => !marks?.has(spot(now, midi))) ?? [];
  }

  /** The clicks before a place, at the tempo it has. */
  private countIn(place: number) {
    const { bars, tempos } = this.score!;
    const { bpm, beat } = tempos.findLast(({ at }) => at <= place + NOTHING) ?? this.tempoHere;
    const opening = tempos[0] ?? this.tempoHere;
    const pulse = pulseAt(this.meters[this.barAt(place)] ?? [4, 4], bpm * beat, opening.bpm * opening.beat);
    return countInto(place, bars.map(({ start }) => start), pulse);
  }

  /** The player plays the chosen hand in tempo, and the other one sounds by itself. */
  private perform(place: number) {
    const { score, audio, piano, chords } = this;
    if (!score) return;
    if (this.playing) this.stop();
    this.forget();
    const { loop } = this;
    if (loop && !within(loop, place)) place = loop.start;
    const end = loop?.end ?? score.end;
    this.began = place;
    const first = chords.findIndex(({ start }) => start >= place - NOTHING);
    const keys = chords.filter(({ start }) => start < end - NOTHING).map(({ start, notes }) => ({ start, keys: [...new Set(notes.map(({ midi }) => midi))] }));
    const performance = new Performance(keys, first < 0 ? keys.length : first);
    this.performance = performance;
    this.performing = piano.accompanied = true;
    this.showPlaying(true);
    piano.clear();
    this.moveTo(place, true);
    const countIn = this.countIn(place);
    const beats = Math.max(...countIn.map(({ number }) => number));
    showCount(ui.countIn, 0, beats);
    const opening = score.tempos[0] ?? this.tempoHere;
    const reach = () => {
      const heard = audio.heard;
      if (heard) performance.reach(heard.at, heard.quarter);
    };
    void audio.playScore({
      ...this.passage(place, end, false),
      countIn,
      places: [...new Set([...score.bars, ...chords].map(({ start }) => start))]
        .filter((time) => time >= place - NOTHING && time < end - NOTHING)
        .sort((a, b) => a - b),
      // The last note may be struck a little late.
      end: end + (WAIT_AT_END * opening.bpm * opening.beat * this.speed) / 60,
      onCount: (index) => showCount(ui.countIn, countIn[index].number, beats),
      onNotes: (notes) => {
        for (const { midi } of notes) piano.hold(midi, undefined, this.hand === 'left');
      },
      onRelease: ({ midi }) => piano.release(midi),
      onPlace: (time) => {
        ui.countIn.hidden = true;
        reach();
        this.moveTo(time);
      },
      onEnd: () => {
        performance.reach(Infinity, 1);
        this.endPerformance();
      },
    });
  }

  /** A key was struck during the performance. */
  private keepTime(midi: number) {
    const { audio, performance, piano, chords } = this;
    const heard = audio.heard;
    const chord = heard && performance ? performance.strike(midi, heard.at, heard.quarter) : undefined;
    if (chord === undefined) {
      piano.showPressed(midi);
      return;
    }
    if (chord === null) piano.showWrong(midi);
    else piano.showCorrect(midi, this.isRight(midi, chords[chord].notes));
    this.showResults();
    this.view.mark(this.due);
  }

  /** At the end, or where the player stopped. */
  private endPerformance() {
    const { performance, parts, settings, view } = this;
    const heard = this.audio.heard;
    if (heard) performance?.reach(heard.at, heard.quarter);
    this.stop();
    this.moveTo(this.began, true);
    if (!performance || performance.empty || !parts) return;
    const rated = review(performance, parts);
    // Stopped before the first bar was over.
    if (rated.total === null) return;
    ui.area.closest('.own')!.classList.add('is-over');
    this.result.open(
      {
        review: rated,
        bpm: Math.round(this.tempoHere.bpm * this.speed),
        hand: view.hasLeftHand ? this.hand : undefined,
        hardest: hardest(this.writtenBars(rated)),
      },
      settings.language,
    );
    view.mark([]);
  }

  private closeResult() {
    if (!this.result.isOpen) return;
    ui.area.closest('.own')!.classList.remove('is-over');
    this.result.close();
    if (this.score) this.view.mark(this.asked);
  }

  /** The scores by written bar. Of a repeated one, the last time counts. */
  private writtenBars(rated: Review | null): Map<number, number> {
    const { bars } = this.score!;
    return new Map([...(rated?.bars ?? [])].sort(([a], [b]) => a - b).map(([bar, score]) => [bars[bar].written, score]));
  }

  /** How the bars went that are over. */
  private gradesOf(rated: Review | null) {
    const now = this.performing ? this.barAt(this.place) : -1;
    return new Map([...this.writtenBars(rated)].filter(([bar]) => bar !== now).map(([bar, score]) => [bar, gradeOf(score)]));
  }

  /** The drawn notes that stand for those struck together too early or too late. */
  private get offBeat(): Map<string, 'early' | 'late'> {
    const off = new Map<string, 'early' | 'late'>();
    for (const [chord, late] of this.performance?.timing ?? []) {
      const outcome = timed(late);
      if (outcome === 'onTime') continue;
      const { notes } = this.chords[chord];
      const right = notes.filter(({ ids }) => this.view.handOf(ids[0]) === 'right');
      const top = (right.length ? right : notes).reduce((a, b) => (b.midi > a.midi ? b : a));
      off.set(top.ids[0], outcome);
    }
    return off;
  }

  play() {
    const { score, loop, place } = this;
    if (this.playing || !score) return;
    // A chosen part is what the player wants to hear, also if they are past it.
    const past = place > (loop ?? score).end - NOTHING;
    this.playFrom(past ? (loop?.start ?? 0) : place);
  }

  pause() {
    if (!this.playing) return;
    if (this.performing) {
      this.endPerformance();
      return;
    }
    const halted = [...this.sounding];
    const at = this.audio.heard?.at ?? this.place;
    this.stop();
    this.showPlaying(false, true);
    this.clock.show(this.timeAt(at));
    this.halted = halted;
    for (const { midi } of halted) this.piano.hold(midi, undefined, this.isRight(midi, halted));
    this.showNotes();
  }

  /** The notes it was paused at give way to what comes next. */
  private leaveHalt() {
    if (!this.halted.length) return;
    for (const { midi } of this.halted) this.piano.release(midi);
    this.halted = [];
    if (this.score) this.showNotes();
  }

  /** Stay at the place reached. */
  private stop() {
    if (this.playing) this.audio.stopSequence();
    this.performing = this.piano.accompanied = false;
    ui.countIn.hidden = true;
    this.sounding.clear();
    this.piano.clear();
    this.showPlaying(false);
    this.moveTo(this.place);
  }
}
