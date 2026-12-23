import { fadeEdges } from './fade';
import { ICONS } from './icons';

export interface Choice {
  id: string;
  text: string;
  /** Markup in front of the text, such as a flag. */
  mark?: string;
  /** Shown at the right-hand end. */
  count?: number;
  /** Set apart from the choice above by a line. */
  apart?: boolean;
}

/** A button that rolls out a list to choose from. */
export class Dropdown {
  private readonly button: HTMLButtonElement;
  private readonly drop: HTMLElement;
  /** Scrolls inside `drop`, whose frame stays put. */
  private readonly list = document.createElement('div');

  constructor(
    host: HTMLElement,
    private readonly onChoose: (id: string) => void,
  ) {
    this.button = host.querySelector('button')!;
    this.drop = host.querySelector<HTMLElement>('.drop')!;
    this.drop.append(this.list);
    this.list.className = 'choices';
    fadeEdges(this.list);
    this.list.setAttribute('role', 'listbox');
    this.button.setAttribute('aria-haspopup', 'listbox');
    this.close();

    this.button.addEventListener('click', () => (this.drop.hidden ? this.open() : this.close()));
    this.list.addEventListener('click', ({ target }) => {
      const option = (target as Element).closest<HTMLElement>('[role=option]');
      if (!option) return;
      this.close();
      this.button.focus();
      this.onChoose(option.dataset.id!);
    });
    host.addEventListener('keydown', (event) => this.onKey(event));
    document.addEventListener('pointerdown', ({ target }) => {
      if (!host.contains(target as Node)) this.close();
    });
    host.addEventListener('focusout', ({ relatedTarget }) => {
      if (relatedTarget && !host.contains(relatedTarget as Node)) this.close();
    });
  }

  show(choices: Choice[], chosen: string) {
    this.list.replaceChildren(
      ...choices.map(({ id, text, mark, count, apart }) => {
        const option = document.createElement('button');
        option.type = 'button';
        option.tabIndex = -1;
        option.className = apart ? 'choice apart' : 'choice';
        option.dataset.id = id;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', String(id === chosen));
        const label = document.createElement('span');
        label.className = 'grow';
        label.textContent = text;
        if (mark !== undefined) option.insertAdjacentHTML('beforeend', `<span class="mark">${mark}</span>`);
        option.append(label);
        if (id === chosen) option.insertAdjacentHTML('beforeend', ICONS.check);
        if (count !== undefined) option.insertAdjacentHTML('beforeend', `<span class="quiet">${count}</span>`);
        return option;
      }),
    );
  }

  private get options() {
    return [...this.list.querySelectorAll<HTMLElement>('[role=option]')];
  }

  private open() {
    this.drop.hidden = false;
    this.button.setAttribute('aria-expanded', 'true');
    const chosen = this.options.find((o) => o.ariaSelected === 'true') ?? this.options[0];
    chosen?.focus({ preventScroll: true });
    if (chosen) this.list.scrollTop = chosen.offsetTop - this.list.clientHeight / 2;
  }

  private close() {
    this.drop.hidden = true;
    this.button.setAttribute('aria-expanded', 'false');
  }

  private onKey(event: KeyboardEvent) {
    const { key } = event;
    if (this.drop.hidden) {
      if (key !== 'ArrowDown') return;
      event.preventDefault();
      this.open();
      return;
    }
    const { options } = this;
    const at = options.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: options.length - 1 }[key];
    if (key === 'Escape') {
      this.close();
      this.button.focus();
    } else if (to !== undefined) {
      event.preventDefault();
      options[Math.max(0, Math.min(options.length - 1, to))].focus();
    }
  }
}
