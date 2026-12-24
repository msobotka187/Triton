export class Stats {
  correct = 0;
  total = 0;
  streak = 0;
  /** The score from before this song, or before its scale was changed. */
  private brought = { correct: 0, total: 0, streak: 0 };

  record(correct: boolean) {
    this.total++;
    if (correct) {
      this.correct++;
      this.streak++;
    } else {
      this.streak = 0;
    }
  }

  /** Whole percent, or null before the first attempt. */
  get percent(): number | null {
    return this.total === 0 ? null : Math.round((100 * this.correct) / this.total);
  }

  /** Take the score along to the next song or scale. */
  carry() {
    const { correct, total, streak } = this;
    this.brought = { correct, total, streak };
  }

  /** Start this song over, with what was brought to it. */
  reset() {
    Object.assign(this, this.brought);
  }

  /** Back to zero, earlier songs included. */
  clear() {
    this.brought = { correct: 0, total: 0, streak: 0 };
    this.reset();
  }
}

export interface Answer {
  correct: boolean;
  expected: number;
}

/** Notes further apart than this, in seconds, were not played as one tune. */
const TOGETHER = 2;

/** One run through an exercise. Only the first attempt at each note is scored. */
export class Practice {
  index = 0;
  /** Whether the current note was answered already, and so is scored. */
  attempted = false;
  /** Wrong answers at the current note, and the score before them. */
  private wrong: { midi: number; time: number }[] = [];
  private before = { correct: 0, total: 0, streak: 0 };
  private lastRight = -Infinity;

  constructor(
    readonly notes: readonly { midi: number }[],
    private readonly stats: Stats,
  ) {}

  get finished() {
    return this.index >= this.notes.length;
  }

  /** Carry on from another note. */
  moveTo(index: number) {
    this.index = index;
    this.attempted = false;
    this.wrong = [];
    this.lastRight = -Infinity;
  }

  /** Judge a key press by MIDI number, at a time in seconds. Returns null once the exercise is finished. */
  answer(midi: number, time = 0): Answer | null {
    if (this.finished) return null;
    const expected = this.notes[this.index].midi;
    const correct = midi === expected;
    if (!this.attempted) {
      const { correct: right, total, streak } = this.stats;
      this.before = { correct: right, total, streak };
      this.stats.record(correct);
    }
    this.attempted = !correct;
    if (correct) {
      this.index++;
      this.wrong = [];
      this.lastRight = time;
    } else {
      this.wrong.push({ midi, time });
    }
    return { correct, expected };
  }

  /** The note to listen for: after what may be a missed one, the tune goes on from the note just played. */
  get awaited(): number | undefined {
    const last = this.wrong.at(-1);
    const ahead = last && [1, 2].find((gap) => this.notes[this.index + gap]?.midi === last.midi);
    return this.notes[ahead ? this.index + ahead + 1 : this.index]?.midi ?? this.notes[this.index]?.midi;
  }

  /**
   * For the microphone, which now and then misses a note. If the last answers
   * were wrong here but are just how the tune goes on after one or two more
   * notes, go on from there. The notes not heard are not scored, and what was
   * played since counts as right. Returns the notes not heard, or null.
   */
  catchUp(): number[] | null {
    for (const gap of [1, 2]) {
      const next = this.index + gap;
      // Two missed notes need more proof than one. At the end there may be less left to go by.
      const count = Math.min(gap + 1, this.notes.length - next);
      const played = this.wrong.slice(-count);
      if (count < 1 || played.length < count) continue;
      const start = count > gap ? played[0].time : this.lastRight;
      if (played.some(({ midi }, i) => midi !== this.notes[next + i].midi)) continue;
      if (played.at(-1)!.time - start > TOGETHER * count) continue;
      const missed = this.notes.slice(this.index, next).map((n) => n.midi);
      Object.assign(this.stats, this.before);
      for (let i = 0; i < count; i++) this.stats.record(true);
      this.index = next + count;
      this.attempted = false;
      this.wrong = [];
      this.lastRight = played.at(-1)!.time;
      return missed;
    }
    return null;
  }
}
