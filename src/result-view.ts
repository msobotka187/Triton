import { STRINGS, type Language } from './i18n';
import { ICONS } from './icons';
import type { Review } from './perform';
import type { Hand } from './sheet-view';

export interface Result {
  review: Review;
  bpm: number;
  /** Null for both, undefined if the sheet has only one. */
  hand: Hand | null | undefined;
  /** The bars that went worst, counted from 0. */
  hardest: number[];
}

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
  const made = document.createElement(tag);
  made.className = className;
  made.textContent = text;
  return made;
};

/** The window over the sheet that says how a performance went. */
export class ResultView {
  private result: Result | null = null;

  constructor(
    private readonly host: HTMLElement,
    private readonly events: {
      onAgain(): void;
      onPractise(bar: number): void;
      onClose(): void;
    },
  ) {
    host.addEventListener('keydown', ({ key }) => key === 'Escape' && events.onClose());
  }

  get isOpen() {
    return this.result !== null;
  }

  close() {
    this.result = null;
    this.host.hidden = true;
    this.host.replaceChildren();
  }

  open(result: Result, language: Language) {
    this.result = result;
    this.relabel(language);
    this.host.hidden = false;
    // For the Escape key, and for screen readers.
    this.host.focus({ preventScroll: true });
  }

  relabel(language: Language) {
    if (!this.result) return;
    const { review, bpm, hand, hardest } = this.result;
    const strings = STRINGS[language];
    this.host.ariaLabel = strings.result;

    const close = element('button', 'result-close');
    close.type = 'button';
    close.innerHTML = ICONS.close;
    close.ariaLabel = close.title = strings.close;
    close.addEventListener('click', this.events.onClose);
    const hands = hand === undefined ? [] : [hand === 'left' ? strings.leftHand : hand === 'right' ? strings.rightHand : strings.bothHands];

    const rows = element('dl', 'result-parts');
    for (const part of ['melody', 'chords', 'rhythm'] as const) {
      const { score } = review[part];
      if (score === null) continue;
      const line = element('i');
      line.style.setProperty('--part', `${score}%`);
      const figure = element('dd');
      figure.append(line, element('b', '', `${score} %`));
      rows.append(element('dt', '', strings[part]), figure);
    }

    const mostly = review.mostly && strings.mostly[review.mostly];
    const text = [mostly, hardest.length ? strings.hardest(hardest.map((bar) => bar + 1)) : ''].filter(Boolean).join(' ');
    const again = element('button', 'key-button is-main', strings.playAgain);
    again.addEventListener('click', this.events.onAgain);
    const buttons = element('div', 'ask-buttons');
    buttons.append(again);
    if (hardest.length) {
      const practise = element('button', 'key-button', strings.practiseBar(this.worst + 1));
      practise.addEventListener('click', () => this.events.onPractise(this.worst));
      buttons.append(practise);
    }
    for (const button of buttons.children) (button as HTMLButtonElement).type = 'button';

    this.host.replaceChildren(
      close,
      element('p', 'result-total', `${review.total} %`),
      element('p', 'quiet', [`${bpm} bpm`, ...hands].join(', ')),
      rows,
      ...(text ? [element('p', 'result-text', text)] : []),
      buttons,
    );
  }

  /** The first of the bars named. */
  private get worst() {
    return this.result!.hardest[0];
  }
}
