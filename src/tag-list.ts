import { fadeEdges } from './fade';
import type { Strings } from './i18n';
import { ICONS } from './icons';
import type { Tag } from './tags';

interface Events {
  onToggle(tag: string, song: string): void;
  onNew(song: string): void;
  onClose(): void;
}

/** Rolls out below a song in the menu, to tick its tags. */
export class TagList {
  /** Scrolls inside `drop`, whose frame stays put. */
  private readonly list = document.createElement('div');
  private button: HTMLElement | null = null;
  /** Id of the song it is open for. */
  song: string | null = null;

  constructor(
    private readonly drop: HTMLElement,
    private readonly events: Events,
  ) {
    this.list.className = 'choices';
    this.list.setAttribute('role', 'group');
    drop.append(this.list);
    fadeEdges(this.list);

    this.list.addEventListener('click', ({ target }) => {
      const choice = (target as Element).closest<HTMLElement>('.choice');
      const { song } = this;
      if (!choice || !song) return;
      if (choice.dataset.id) return events.onToggle(choice.dataset.id, song);
      this.close(true);
      events.onNew(song);
    });
    drop.addEventListener('keydown', (event) => this.onKey(event));
    document.addEventListener('pointerdown', ({ target }) => {
      if (!drop.contains(target as Node) && !this.button?.contains(target as Node)) this.close();
    });
    drop.addEventListener('focusout', ({ relatedTarget }) => {
      if (relatedTarget && !drop.contains(relatedTarget as Node) && relatedTarget !== this.button) this.close();
    });
    let width = innerWidth;
    addEventListener('resize', () => {
      if (innerWidth !== width) this.close();
      width = innerWidth;
    });
  }

  /** The button lies in the caption of a card. */
  toggle(button: HTMLElement, song: string, tags: readonly Tag[], strings: Strings) {
    const wasOpen = this.song === song;
    this.close();
    if (wasOpen) return;
    this.song = song;
    this.button = button;
    button.ariaExpanded = 'true';
    this.list.ariaLabel = strings.tags;
    this.list.replaceChildren(
      ...tags.map(({ id, name, colour }) => {
        const choice = this.makeChoice(name, '<span class="dot"></span>');
        choice.dataset.id = id;
        choice.querySelector<HTMLElement>('.dot')!.style.background = colour;
        choice.insertAdjacentHTML('beforeend', ICONS.check);
        return choice;
      }),
      this.makeChoice(strings.newTag, ICONS.add),
    );
    if (tags.length) this.list.lastElementChild!.classList.add('apart');
    this.update(tags);
    this.drop.hidden = false;
    this.place(button.closest('.caption')!);
    this.list.querySelector<HTMLElement>('.choice')!.focus({ preventScroll: true });
  }

  /** Tick the tags the song has. */
  update(tags: readonly Tag[]) {
    for (const choice of this.list.querySelectorAll<HTMLElement>('[data-id]')) {
      const tag = tags.find(({ id }) => id === choice.dataset.id);
      choice.ariaPressed = String(Boolean(this.song && tag?.songs.includes(this.song)));
    }
  }

  close(focus = false) {
    const { button } = this;
    if (!button) return;
    this.song = this.button = null;
    this.drop.hidden = true;
    button.ariaExpanded = 'false';
    if (focus) button.focus({ preventScroll: true });
    this.events.onClose();
  }

  private makeChoice(text: string, mark: string) {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.className = 'choice';
    choice.innerHTML = `<span class="mark">${mark}</span><span class="grow"></span>`;
    choice.querySelector('.grow')!.textContent = text;
    return choice;
  }

  /** Below the caption, or above it where the window ends. */
  private place(caption: Element) {
    const { drop } = this;
    const around = drop.offsetParent!.getBoundingClientRect();
    const { top, bottom, right } = caption.getBoundingClientRect();
    const height = drop.offsetHeight;
    const gap = 8;
    const above = bottom + gap + height > innerHeight && top - gap - height > 0;
    drop.style.top = `${(above ? top - gap - height : bottom + gap) - around.top}px`;
    // A long name can make it wider than the card, which may stand at the left edge.
    drop.style.right = `${around.right - Math.max(right, drop.offsetWidth + gap)}px`;
  }

  private onKey(event: KeyboardEvent) {
    const choices = [...this.list.querySelectorAll<HTMLElement>('.choice')];
    const at = choices.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: choices.length - 1 }[event.key];
    if (event.key === 'Escape') this.close(true);
    else if (to !== undefined) {
      event.preventDefault();
      choices[Math.max(0, Math.min(choices.length - 1, to))].focus();
    }
  }
}
