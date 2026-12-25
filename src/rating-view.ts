import { STRINGS, type Language } from './i18n';
import type { RhythmOutcome } from './perform';
import { CHORDS, MELODY, type Rating, type rate } from './rating';

type Ratings = ReturnType<typeof rate> & { rhythm?: Rating<RhythmOutcome> };

/** The ratings beside the row of boxes, and the list behind them that says where they come from. */
export class RatingView {
  private readonly button: HTMLButtonElement;
  private readonly drop: HTMLElement;
  private ratings: Ratings | null = null;
  private language: Language = 'en';

  constructor(host: HTMLElement) {
    this.button = host.querySelector('button')!;
    this.drop = host.querySelector<HTMLElement>('.drop')!;
    this.button.addEventListener('click', () => this.open(this.drop.hidden !== false));
    host.addEventListener('keydown', ({ key }) => key === 'Escape' && this.open(false));
    document.addEventListener('pointerdown', ({ target }) => {
      if (!host.contains(target as Node)) this.open(false);
    });
    this.open(false);
  }

  /** @param timed whether the rhythm is rated as well */
  show(ratings: Ratings | null, language: Language, timed = false) {
    this.ratings = ratings;
    this.language = language;
    const strings = STRINGS[language];
    const figure = (name: string, score: number | null = null) => {
      const place = document.createElement('span');
      const value = document.createElement('b');
      value.textContent = score === null ? '–' : `${score} %`;
      place.append(`${name} `, value);
      return place;
    };
    this.button.replaceChildren(figure(strings.melody, ratings?.melody.score), figure(strings.chords, ratings?.chords.score));
    if (timed) this.button.append(figure(strings.rhythm, ratings?.rhythm?.score));
    this.button.title = strings.rating;
    this.button.disabled = !ratings || (ratings.melody.score === null && ratings.chords.score === null);
    if (this.button.disabled) this.open(false);
    else if (!this.drop.hidden) this.list();
  }

  private open(open: boolean) {
    this.drop.hidden = !open;
    this.button.ariaExpanded = String(open);
    if (open) this.list();
  }

  private list() {
    const { ratings, drop } = this;
    if (!ratings) return;
    const { melody, chords, rhythm, melodyOutcomes, chordOutcomes, rhythmOutcomes } = STRINGS[this.language];
    drop.replaceChildren(
      ...this.table(melody, ratings.melody, MELODY, melodyOutcomes),
      ...this.table(chords, ratings.chords, CHORDS, chordOutcomes),
      ...(ratings.rhythm ? this.table(rhythm, ratings.rhythm, null, rhythmOutcomes) : []),
    );
  }

  private table<Outcome extends string>(
    name: string,
    { score, outcomes }: Rating<Outcome>,
    /** What each outcome counts, if that is always the same. */
    counts: Record<Outcome, number> | null,
    texts: Record<Outcome, string>,
  ) {
    if (score === null) return [];
    const table = document.createElement('table');
    table.createCaption().textContent = name;
    // In the order they are listed in, from right to worst.
    for (const outcome of Object.keys(counts ?? texts) as Outcome[]) {
      const times = outcomes.get(outcome);
      if (!times) continue;
      const row = table.insertRow();
      row.insertCell().textContent = texts[outcome];
      row.insertCell().textContent = `${times}×`;
      if (counts) row.insertCell().textContent = `${counts[outcome]} %`;
    }
    return [table];
  }
}
