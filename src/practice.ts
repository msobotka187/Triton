export class Stats {
  correct = 0;
  total = 0;
  streak = 0;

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

  reset() {
    this.correct = this.total = this.streak = 0;
  }
}

export interface Answer {
  correct: boolean;
  expected: number;
}

/** One run through an exercise. Only the first attempt at each note is scored. */
export class Practice {
  index = 0;
  private attempted = false;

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
  }

  /** Judge a key press by MIDI number. Returns null once the exercise is finished. */
  answer(midi: number): Answer | null {
    if (this.finished) return null;
    const expected = this.notes[this.index].midi;
    const correct = midi === expected;
    if (!this.attempted) this.stats.record(correct);
    this.attempted = !correct;
    if (correct) this.index++;
    return { correct, expected };
  }
}
