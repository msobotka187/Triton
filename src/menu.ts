import { Dropdown } from './dropdown';
import { fadeEdges } from './fade';
import { countSongs, STRINGS } from './i18n';
import { ICONS } from './icons';
import { makeKeyBar } from './key-bar';
import type { Settings } from './settings';
import { detailsOf, exerciseOf, FILTERS, keyOf, search, SONGS, songOf, songsIn, titleOf, type Filter, type Song } from './songs';
import type { Report, Sheets } from './sheets';
import { drawOpening } from './staff';

interface Card {
  song: Song;
  element: HTMLElement;
  /** Key the opening is drawn in. */
  drawnIn?: string;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** The page with all songs. */
export class Menu {
  private filter: Filter = 'all';
  private readonly heading = $('heading');
  private readonly count = $('count');
  private readonly field = $<HTMLInputElement>('search');
  private readonly grid = $('grid');
  private readonly nothing = $('nothing');
  private readonly note = $('sheets-note');
  private readonly add = $<HTMLButtonElement>('add-sheets');
  private readonly cards: Card[];
  /** Cards of the player's own sheets, which come and go. */
  private sheetCards: Card[] = [];
  private readonly categories: Dropdown;
  /** Where the page was scrolled to when a song was opened. */
  private scrolled = 0;

  constructor(
    private readonly settings: Settings,
    private readonly sheets: Sheets,
    private readonly onStar: (id: string) => void,
  ) {
    this.cards = SONGS.map((song) => ({ song, element: this.makeCard(song) }));
    this.grid.append(...this.cards.map(({ element }) => element));
    this.categories = new Dropdown($('category'), (id) => {
      this.filter = id as Filter;
      this.field.value = '';
      this.say('');
      this.render();
      scrollTo(0, 0);
    });
    this.field.addEventListener('input', () => {
      this.render();
      scrollTo(0, 0);
    });

    const picker = $<HTMLInputElement>('sheet-files');
    this.add.addEventListener('click', () => picker.click());
    picker.addEventListener('change', () => {
      const files = [...picker.files!];
      picker.value = ''; // so that the same file can be chosen again
      void this.addSheets(files);
    });
    // Files can be dropped on the menu too. Anywhere else the browser would leave the page to open them.
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files');
    document.addEventListener('dragover', (event) => hasFiles(event) && event.preventDefault());
    document.addEventListener('drop', (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (document.body.dataset.page === 'menu') void this.addSheets([...event.dataTransfer!.files]);
    });

    // The browser would otherwise scroll by itself before the songs are back.
    history.scrollRestoration = 'manual';
    makeKeyBar($('key-bar'));
    fadeEdges(document.scrollingElement!, document.body, this.grid.closest<HTMLElement>('.menu')!);
    const up = $('to-top');
    addEventListener('scroll', () => (up.hidden = scrollY < innerHeight / 2), { passive: true });
    up.addEventListener('click', () => {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
      // The button is about to hide, so the keyboard goes on from the top.
      $('category').querySelector('button')!.focus({ preventScroll: true });
    });
  }

  private async addSheets(files: File[]) {
    if (!files.length || this.add.disabled) return;
    this.add.disabled = true;
    try {
      const report = await this.sheets.add(files, (number) => this.say(this.strings.adding(number, files.length)));
      if (report.added || report.already) {
        this.filter = 'sheets';
        this.field.value = '';
      }
      this.render();
      this.say(this.describe(report));
      scrollTo(0, 0);
    } finally {
      this.add.disabled = false;
    }
  }

  private get strings() {
    return STRINGS[this.settings.language];
  }

  private describe({ added, already, refused }: Report): string {
    const { strings } = this;
    const files = refused.map(({ name, reason }) => `${name} (${strings.refusals[reason]})`).join(', ');
    return [added && strings.added(added), already && strings.already(already), files && strings.refused(files)]
      .filter(Boolean)
      .join(' ');
  }

  private say(text: string) {
    this.note.textContent = text;
    this.note.hidden = !text;
  }

  /** Bring the cards in line with the sheets there are, which come before the songs. */
  private updateSheetCards() {
    const old = new Map(this.sheetCards.map((card) => [card.song.sheet, card]));
    this.sheetCards = this.sheets.all.map((sheet) => {
      const known = old.get(sheet);
      const song = known?.song ?? songOf(sheet);
      const element = known?.element ?? this.makeCard(song);
      const src = `data:image/svg+xml,${encodeURIComponent(sheet.opening)}`;
      const opening = element.querySelector('.opening')!;
      // Editing a sheet changes it.
      if (opening.querySelector('img')?.src !== src) {
        const picture = new Image();
        picture.alt = '';
        picture.src = src;
        opening.replaceChildren(picture);
      }
      return known ?? { song, element };
    });
    for (const [sheet, card] of old) if (!this.sheets.all.includes(sheet!)) card.element.remove();
    this.grid.prepend(...this.sheetCards.map(({ element }) => element));
  }

  private makeCard({ id, category }: Song) {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `
      <div class="opening" aria-hidden="true"></div>
      <div class="caption">
        <div class="about">
          <h2><a href="#/${category === 'sheets' ? 'sheet' : 'song'}/${id}"></a></h2>
          <p><span class="dot ${category}"></span><span class="details"></span></p>
        </div>
        <button class="star" type="button">${ICONS.star}</button>
      </div>`;
    card.querySelector('.star')!.addEventListener('click', () => this.onStar(id));
    return card;
  }

  /** Bring everything in line with the settings, the chosen category and the search. */
  render() {
    const { settings, filter } = this;
    const { language, favourites, scales } = settings;
    const { strings } = this;
    const text = this.field.value.trim();
    this.updateSheetCards();
    const sheets = this.sheetCards.map(({ song }) => song);
    const cards = [...this.sheetCards, ...this.cards];

    for (const card of cards) {
      const { song, element } = card;
      if (!song.sheet) {
        const key = keyOf(song, scales);
        if (card.drawnIn !== key.id) {
          drawOpening(element.querySelector('.opening')!, exerciseOf(song, key), key);
          card.drawnIn = key.id;
        }
      }
      element.querySelector('a')!.textContent = titleOf(song, language);
      element.querySelector('.details')!.textContent = detailsOf(song, scales, language);
      showStar(element.querySelector('.star')!, favourites.includes(song.id), strings);
    }

    // A search from "All songs" also finds the exercises.
    const within = text && filter === 'all' ? [...sheets, ...SONGS] : songsIn(filter, favourites, sheets);
    const shown = new Set(search(within, text, scales, language));
    for (const { song, element } of cards) element.hidden = !shown.has(song);

    this.heading.textContent = strings[filter];
    this.count.textContent = countSongs(language, shown.size);
    this.nothing.hidden = shown.size > 0;
    this.nothing.textContent = text ? strings.noMatch(text) : filter === 'sheets' ? strings.noSheets : strings.noFavourites;
    this.categories.show(
      FILTERS.map((id) => ({
        id,
        text: strings[id],
        count: songsIn(id, favourites, sheets).length,
        mark: id === 'all' ? '' : id === 'favourites' ? ICONS.star : `<span class="dot ${id}"></span>`,
        apart: id === 'classical' || id === 'exercises',
      })),
      filter,
    );
  }

  /** A song starts at its top; the menu comes back where it was. */
  leave() {
    this.scrolled = scrollY;
    this.say('');
    scrollTo(0, 0);
  }

  enter() {
    this.render();
    scrollTo(0, this.scrolled);
  }
}

export function showStar(
  star: HTMLElement,
  on: boolean,
  { addFavourite, removeFavourite }: { addFavourite: string; removeFavourite: string },
) {
  star.setAttribute('aria-pressed', String(on));
  star.ariaLabel = star.title = on ? removeFavourite : addFavourite;
}
